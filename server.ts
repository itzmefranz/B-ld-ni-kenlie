import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const UPSTREAM = 'https://api.mangadex.org';
const API_UA = 'manga-catalog/1.0';
const ALLOWED = ['/manga', '/chapter', '/at-home/server', '/cover', '/author', '/tag', '/scanlation-group', '/user'];
const MIN_INTERVAL = 300;
const CACHE_TTL = 180_000;
const MAX_CACHE = 400;

type CacheEntry = { at: number; status: number; ctype: string; body: Buffer };
const cache = new Map<string, CacheEntry>();
let lastCall = 0;
let queue: Promise<unknown> = Promise.resolve();

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function rateLimited<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = MIN_INTERVAL - (Date.now() - lastCall);
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

async function upstream(fullPath: string): Promise<{ status: number; ctype: string; body: Buffer }> {
  return rateLimited(async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetch(UPSTREAM + fullPath, {
          headers: { 'User-Agent': API_UA, Accept: 'application/json' },
        });
        if (res.status === 429 && attempt < 3) {
          const retry = Number(res.headers.get('retry-after') || 5);
          await sleep(Math.min(Math.max(retry, 1), 25) * 1000);
          continue;
        }
        return {
          status: res.status,
          ctype: res.headers.get('content-type') || 'application/json',
          body: Buffer.from(await res.arrayBuffer()),
        };
      } catch (err) {
        if (attempt === 3) {
          return {
            status: 502,
            ctype: 'application/json',
            body: Buffer.from(JSON.stringify({ result: 'error', errors: [{ detail: String(err) }] })),
          };
        }
        await sleep(500);
      }
    }
    return {
      status: 429,
      ctype: 'application/json',
      body: Buffer.from('{"result":"error","errors":[{"detail":"rate limited"}]}'),
    };
  });
}

function send(res: http.ServerResponse, status: number, ctype: string, body: Buffer, cached = false) {
  res.writeHead(status, {
    'Content-Type': ctype,
    'Content-Length': body.length,
    'Cache-Control': cached ? 'public, max-age=60' : 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function mediaTarget(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    const hostOk = url.hostname === 'uploads.mangadex.org' || url.hostname.endsWith('.mangadex.network');
    const pathOk = /^\/(covers|data-saver|data)\//.test(url.pathname);
    if (url.protocol !== 'https:' || !hostOk || !pathOk) return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function handleMedia(res: http.ServerResponse, target: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const upstreamRes = await fetch(target, {
        headers: { 'User-Agent': API_UA },
      });
      if (upstreamRes.status === 429 && attempt < 2) {
        const retry = Number(upstreamRes.headers.get('retry-after') || 2);
        await sleep(Math.min(Math.max(retry, 1), 10) * 1000);
        continue;
      }
      if (!upstreamRes.ok || !upstreamRes.body) {
        send(res, upstreamRes.status, 'text/plain; charset=utf-8', Buffer.from('Image unavailable'));
        return;
      }
      res.writeHead(upstreamRes.status, {
        'Content-Type': upstreamRes.headers.get('content-type') || 'image/jpeg',
        'Content-Length': upstreamRes.headers.get('content-length') || undefined,
        'Cache-Control': 'public, max-age=86400',
      });
      const reader = upstreamRes.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(value);
        }
      } finally {
        reader.releaseLock();
      }
      res.end();
      return;
    } catch {
      if (attempt === 2) {
        send(res, 502, 'text/plain; charset=utf-8', Buffer.from('Image proxy error'));
      }
    }
  }
}

async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, fullPath: string, query: string) {
  const target = fullPath + (query ? `?${query}` : '');
  if (req.method !== 'GET' || fullPath.includes('..') || !ALLOWED.some((p) => target.startsWith(p))) {
    send(res, 400, 'application/json', Buffer.from('{"result":"error","errors":[{"detail":"invalid endpoint"}]}'));
    return;
  }

  const hit = cache.get(target);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    send(res, hit.status, hit.ctype, hit.body, true);
    return;
  }

  const result = await upstream(target);
  if (result.status === 200) {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(target, { at: Date.now(), ...result });
  }
  send(res, result.status, result.ctype, result.body);
}

async function handleStatic(res: http.ServerResponse, pathname: string) {
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST, relative);
  if (!candidate.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let file = candidate;
  try {
    const stat = await fs.stat(file);
    if (stat.isDirectory()) file = path.join(file, 'index.html');
  } catch {
    file = path.join(DIST, 'index.html');
  }

  try {
    const body = await fs.readFile(file);
    send(res, 200, MIME[path.extname(file)] || 'application/octet-stream', body);
  } catch {
    send(res, 404, 'text/plain; charset=utf-8', Buffer.from('Build the app first with: npm run build'));
  }
}

const port = Number(process.argv[2] || process.env.PORT || 8000);
const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  if (url.pathname === '/api/media') {
    const target = mediaTarget(url.searchParams.get('url') || '');
    if (!target) {
      send(res, 400, 'text/plain; charset=utf-8', Buffer.from('Invalid media URL'));
      return;
    }
    handleMedia(res, target).catch(() => {
      if (!res.headersSent) send(res, 502, 'text/plain; charset=utf-8', Buffer.from('Image proxy error'));
      else res.end();
    });
    return;
  }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    handleApi(req, res, url.pathname.slice(4) || '/', url.search.slice(1)).catch(() => {
      send(res, 500, 'application/json', Buffer.from('{"result":"error"}'));
    });
    return;
  }
  handleStatic(res, url.pathname).catch(() => {
    send(res, 500, 'text/plain; charset=utf-8', Buffer.from('Internal error'));
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`MangaVerse running at http://127.0.0.1:${port}`);
});
