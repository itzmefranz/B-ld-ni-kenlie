import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const KATANA = 'https://mangakatana.com';
const FREEAPI = 'https://freeapi.pro';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const MIN_INTERVAL = 250;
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

export interface Manga {
  id: string;
  title: string;
  coverUrl: string;
  status: string;
  genres: string[];
  description: string;
  chapterCount: number;
  latestChapter?: string;
  sourceUrl: string;
}

export interface Chapter {
  id: string;
  chapter: string;
  title: string;
  date: string;
}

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

async function fetchText(url: string): Promise<string> {
  return rateLimited(async () => {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*' } });
    if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
    return res.text();
  });
}

function decodeHtml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function imageProxy(url: string): string {
  return `/api/image?u=${encodeURIComponent(url)}`;
}

function group1(pattern: RegExp, text: string): string {
  return text.match(pattern)?.[1]?.trim() || '';
}

function parseItems(html: string): Manga[] {
  const chunks = html.split('<div class="item"').slice(1);
  const items: Manga[] = [];
  for (const chunk of chunks) {
    const slug = group1(/href="https:\/\/mangakatana\.com\/manga\/([^"]+)"/, chunk);
    const title = decodeHtml(group1(/<h3 class="title">\s*<a[^>]*>([^<]+)<\/a>/, chunk));
    if (!slug || !title) continue;
    const cover = group1(/<img[^>]+src="(https:\/\/mangakatana\.com\/imgs\/cover\/[^"]+)"/, chunk);
    const statusRaw = group1(/<div class="status ([^"]+)"/, chunk);
    const genresBlock = chunk.match(/<div class="genres[^"]*">([\s\S]*?)<\/div>/)?.[1] || '';
    const genres = [...genresBlock.matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map((m) => decodeHtml(m[1]));
    const summaryBlock = chunk.match(/<div class="summary[^"]*">([\s\S]*?)<\/div>/)?.[1] || '';
    const latestChapter = decodeHtml(chunk.match(/<div class="chapter">\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || '');
    items.push({
      id: slug,
      title,
      coverUrl: cover ? imageProxy(cover) : '',
      status: statusRaw || 'ongoing',
      genres,
      description: decodeHtml(summaryBlock),
      chapterCount: 0,
      ...(latestChapter ? { latestChapter } : {}),
      sourceUrl: `${KATANA}/manga/${slug}`,
    });
  }
  return items;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchScore(title: string, query: string): number {
  const nt = normalize(title);
  const nq = normalize(query);
  if (!nt || !nq) return 0;
  if (nt === nq) return 100;
  if (nt.startsWith(`${nq} `)) return 80;
  if (nt.includes(nq)) return 60;
  const tokens = nq.split(' ');
  if (tokens.length > 1 && tokens.every((t) => nt.split(' ').includes(t))) return 40;
  return 0;
}

function catalogUrl(params: URLSearchParams): string {
  const q = (params.get('q') || '').trim();
  const genre = (params.get('genre') || '').replace(/[^a-z0-9-]/gi, '');
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
  const suffix = page > 1 ? `/page/${page}` : '';
  if (q) return `${KATANA}/?search=${encodeURIComponent(q)}${page > 1 ? `&page=${page}` : ''}`;
  if (genre) return `${KATANA}/genre/${genre}${suffix}`;
  return `${KATANA}/manga${suffix}`;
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

function sendJson(res: http.ServerResponse, status: number, payload: unknown, cached = false) {
  send(res, status, 'application/json; charset=utf-8', Buffer.from(JSON.stringify(payload)), cached);
}

function mediaHostOk(hostname: string): boolean {
  return hostname === 'mangakatana.com' || hostname.endsWith('.mangakatana.com') || hostname === 'freeapi.pro';
}

async function handleImage(res: http.ServerResponse, raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    send(res, 400, 'text/plain', Buffer.from('Invalid image URL'));
    return;
  }
  if (url.protocol !== 'https:' || !mediaHostOk(url.hostname)) {
    send(res, 400, 'text/plain', Buffer.from('Invalid image host'));
    return;
  }
  try {
    const upstream = await fetch(url.toString(), { headers: { 'User-Agent': UA, Referer: `${KATANA}/` } });
    if (!upstream.ok || !upstream.body) {
      send(res, upstream.status, 'text/plain', Buffer.from('Image unavailable'));
      return;
    }
    const ctype = upstream.headers.get('content-type') || '';
    res.writeHead(upstream.status, {
      'Content-Type': ctype.startsWith('image/') ? ctype : 'image/jpeg',
      'Cache-Control': 'public, max-age=86400',
    });
    const reader = upstream.body.getReader();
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
  } catch {
    send(res, 502, 'text/plain', Buffer.from('Image proxy error'));
  }
}

async function searchCandidates(q: string): Promise<Manga[]> {
  const html = await fetchText(`${KATANA}/?search=${encodeURIComponent(q)}`);
  const fromHtml = parseItems(html);
  if (fromHtml.length === 0) {
    const freeRaw = await fetchText(`${FREEAPI}/api/manga?action=search&q=${encodeURIComponent(q)}`);
    const freeData = JSON.parse(freeRaw);
    for (const item of freeData.results || []) {
      const slug = item.sourceId || item.path?.replace('/manga/', '');
      if (!slug) continue;
      const cover = item.cover?.startsWith('/') ? imageProxy(FREEAPI + item.cover) : item.cover ? imageProxy(item.cover) : '';
      fromHtml.push({
        id: slug,
        title: item.name,
        coverUrl: cover,
        status: (item.status || 'unknown').toLowerCase(),
        genres: item.genres || [],
        description: '',
        chapterCount: 0,
        sourceUrl: `${KATANA}/manga/${slug}`,
      });
    }
  }
  return fromHtml;
}

async function handleSearch(res: http.ServerResponse, q: string) {
  const found = new Map<string, { manga: Manga; score: number }>();
  let exactFound = false;
  for (let attempt = 0; attempt < 4 && !exactFound; attempt++) {
    try {
      const candidates = await searchCandidates(q);
      for (const manga of candidates) {
        const score = matchScore(manga.title, q);
        if (score > 0 && !found.has(manga.id)) {
          found.set(manga.id, { manga, score });
          if (score === 100) exactFound = true;
        }
      }
      if (exactFound) break;
    } catch {
      // retry flaky upstream search
    }
    await sleep(200);
  }
  const scored = [...found.values()].sort((a, b) => b.score - a.score || a.manga.title.localeCompare(b.manga.title));
  const exact = scored.filter((entry) => entry.score === 100);
  const data = (exact.length ? exact : scored).map((entry) => entry.manga);
  sendJson(res, 200, { data, hasMore: false, total: data.length, fetchedAt: new Date().toISOString() });
}

async function handleCatalog(res: http.ServerResponse, params: URLSearchParams) {
  const q = (params.get('q') || '').trim();
  if (q) {
    await handleSearch(res, q);
    return;
  }
  const url = catalogUrl(params);
  const html = await fetchText(url);
  const items = parseItems(html);
  const hasMore = html.includes('next page-numbers');
  sendJson(res, 200, { data: items, hasMore, total: items.length, fetchedAt: new Date().toISOString() });
}

async function handleTitle(res: http.ServerResponse, id: string) {
  if (!/^[a-z0-9-]+\.\d+$/i.test(id)) {
    sendJson(res, 400, { error: 'Invalid title id' });
    return;
  }
  const raw = await fetchText(`${FREEAPI}/api/manga?action=chapters&id=${encodeURIComponent(id)}`);
  const data = JSON.parse(raw);
  if (!data.success) throw new Error(data.error || 'Title not found');

  const cover = data.cover?.startsWith('/')
    ? imageProxy(FREEAPI + data.cover)
    : data.cover
      ? imageProxy(data.cover)
      : '';
  const manga: Manga = {
    id: data.sourceId || id,
    title: data.title || id,
    coverUrl: cover,
    status: (data.status || 'unknown').toLowerCase(),
    genres: data.genres || [],
    description: (data.summary || '').replace(/<[^>]+>/g, '').trim(),
    chapterCount: (data.chapters || []).length,
    sourceUrl: `${KATANA}/manga/${id}`,
  };
  const chapters: Chapter[] = (data.chapters || []).map((c: Record<string, string>) => ({
    id: c.chapterId,
    chapter: c.number,
    title: c.name,
    date: c.date,
  }));
  sendJson(res, 200, { manga, chapters, fetchedAt: new Date().toISOString() });
}

async function handlePages(res: http.ServerResponse, chapterId: string) {
  if (!/^[a-z0-9-]+\.\d+\/c[0-9.]+$/i.test(chapterId)) {
    sendJson(res, 400, { error: 'Invalid chapter id' });
    return;
  }
  const raw = await fetchText(`${FREEAPI}/api/manga?action=pages&id=${encodeURIComponent(chapterId)}`);
  const data = JSON.parse(raw);
  if (!data.success) throw new Error(data.error || 'Pages unavailable');
  const images = (data.pages || []).map((p: { url: string }) =>
    imageProxy(p.url.startsWith('/') ? FREEAPI + p.url : p.url)
  );
  sendJson(res, 200, { images });
}

async function handleApi(res: http.ServerResponse, url: URL) {
  const p = url.pathname;
  const key = url.pathname + url.search;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    send(res, hit.status, hit.ctype, hit.body, true);
    return;
  }

  let result: { status: number; ctype: string; body: Buffer };
  try {
    if (p === '/api/updates') {
      const html = await fetchText(`${KATANA}/?latest=1`);
      const items = parseItems(html);
      sendJson(res, 200, { data: items, hasMore: false, total: items.length, fetchedAt: new Date().toISOString() });
      return;
    }
    if (p === '/api/catalog') {
      await handleCatalog(res, url.searchParams);
      return;
    }
    if (p === '/api/genres') {
      result = {
        status: 200,
        ctype: 'application/json; charset=utf-8',
        body: Buffer.from(
          JSON.stringify([
            ['Action', 'action'], ['Adventure', 'adventure'], ['Comedy', 'comedy'], ['Drama', 'drama'],
            ['Fantasy', 'fantasy'], ['Harem', 'harem'], ['Historical', 'historical'], ['Horror', 'horror'],
            ['Isekai', 'isekai'], ['Josei', 'josei'], ['Mecha', 'mecha'], ['Mystery', 'mystery'],
            ['Romance', 'romance'], ['Sci-Fi', 'sci-fi'], ['Seinen', 'seinen'], ['Shoujo', 'shoujo'],
            ['Shounen', 'shounen'], ['Slice of Life', 'slice-of-life'], ['Sports', 'sports'],
            ['Supernatural', 'supernatural'], ['Thriller', 'thriller'], ['Tragedy', 'tragedy'],
          ])
        ),
      };
    } else if (p.startsWith('/api/title/')) {
      await handleTitle(res, decodeURIComponent(p.slice('/api/title/'.length)));
      return;
    } else if (p.startsWith('/api/pages/')) {
      await handlePages(res, decodeURIComponent(p.slice('/api/pages/'.length)));
      return;
    } else {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
  } catch (err) {
    sendJson(res, 502, { error: String(err) });
    return;
  }
  if (result.status === 200 && result.ctype.includes('json')) {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), ...result });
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
  if (req.method !== 'GET') {
    send(res, 405, 'text/plain', Buffer.from('Method not allowed'));
    return;
  }
  if (url.pathname === '/api/image') {
    handleImage(res, url.searchParams.get('u') || '').catch(() => {
      if (!res.headersSent) send(res, 502, 'text/plain', Buffer.from('Image proxy error'));
      else res.end();
    });
    return;
  }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    handleApi(res, url).catch(() => sendJson(res, 500, { error: 'Internal error' }));
    return;
  }
  handleStatic(res, url.pathname).catch(() => send(res, 500, 'text/plain', Buffer.from('Internal error')));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`MangaVerse running at http://127.0.0.1:${port}`);
});
