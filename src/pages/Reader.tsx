import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Settings2 } from 'lucide-react';
import {
  coverUrl,
  displayTitle,
  getChapterPages,
  getChapters,
  getCoverFileName,
  getManga,
  isReadable,
  lastReadKey,
  mediaUrl,
  type Chapter,
  type Manga,
} from '../api';

function chapterNumber(chapter: string | null): number {
  return parseFloat(chapter || '0') || 0;
}

export default function Reader() {
  const { id = '', chapter: chapterParam = '' } = useParams();
  const navigate = useNavigate();
  const target = decodeURIComponent(chapterParam);

  const [manga, setManga] = useState<Manga | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [current, setCurrent] = useState<Chapter | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [quality, setQuality] = useState<'saver' | 'high'>('saver');
  const [pages, setPages] = useState<{ saver: string[]; high: string[] }>({ saver: [], high: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [retry, setRetry] = useState(0);
  const [emptyPages, setEmptyPages] = useState(false);

  const index = chapters.findIndex((c) => c.id === current?.id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setManga(null);
    setChapters([]);
    setCurrent(null);
    setPages({ saver: [], high: [] });
    setEmptyPages(false);
    getManga(id)
      .then(async (res) => {
        if (!active) return;
        setManga(res.data);
        const langs = res.data.attributes.availableTranslatedLanguages || [];
        const lang = langs.includes('en') ? 'en' : langs[0] || 'en';

        let collected: Chapter[] = [];
        let total = 0;
        for (let offset = 0; offset < 500; offset += 100) {
          const batch = await getChapters(id, { language: lang, limit: 100, offset, order: 'asc' });
          if (!active) return;
          total = batch.total || 0;
          collected.push(...batch.data);
          const hasTarget = collected.some((c) => c.attributes.chapter === target && isReadable(c));
          if (hasTarget || collected.some(isReadable) || batch.data.length < 100 || total <= offset + batch.data.length) {
            break;
          }
        }

        const exact = await getChapters(id, { language: lang, chapter: target, limit: 20 });
        if (!active) return;
        const merged = new Map<string, Chapter>();
        [...collected, ...exact.data].forEach((c) => merged.set(c.id, c));
        const all = [...merged.values()].sort((a, b) => chapterNumber(a.attributes.chapter) - chapterNumber(b.attributes.chapter));
        const readable = all.filter(isReadable);
        setChapters(readable);

        const wanted = readable.find((c) => c.attributes.chapter === target);
        if (wanted) {
          setCurrent(wanted);
        } else if (readable.length) {
          const wantedNum = chapterNumber(target);
          const nearest = readable.reduce((best, c) =>
            Math.abs(chapterNumber(c.attributes.chapter) - wantedNum) < Math.abs(chapterNumber(best.attributes.chapter) - wantedNum)
              ? c
              : best
          );
          navigate(`/read/${id}/${encodeURIComponent(nearest.attributes.chapter || '0')}`, { replace: true });
        }
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, target, navigate]);

  useEffect(() => {
    if (!current) return;
    localStorage.setItem(lastReadKey(id), current.attributes.chapter || target);
    let active = true;
    setError('');
    setEmptyPages(false);
    getChapterPages(current.id)
      .then((res) => {
        if (!active) return;
        const saver = res.chapter.dataSaver || [];
        const high = res.chapter.data || [];
        if (!saver.length && !high.length) {
          const next = chapters[index + 1] || chapters[index - 1];
          if (next && next.id !== current.id) {
            navigate(`/read/${id}/${encodeURIComponent(next.attributes.chapter || '0')}`, { replace: true });
            return;
          }
          setEmptyPages(true);
          return;
        }
        const h = res.chapter.hash;
        const base = res.baseUrl;
        setPages({
          saver: saver.map((f) => mediaUrl(`${base}/data-saver/${h}/${f}`)),
          high: high.map((f) => mediaUrl(`${base}/data/${h}/${f}`)),
        });
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [current, id, target, retry, chapters, index, navigate]);

  useEffect(() => {
    setImages(quality === 'high' && pages.high.length ? pages.high : pages.saver);
  }, [quality, pages]);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(100, Math.round((window.scrollY / max) * 100)) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [images]);

  const go = (delta: number) => {
    const next = index + delta;
    if (next >= 0 && next < chapters.length) {
      navigate(`/read/${id}/${encodeURIComponent(chapters[next].attributes.chapter || '0')}`);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (loading) {
    return (
      <div className="container page-state">
        <div className="state-box">Loading chapter…</div>
      </div>
    );
  }

  if (!manga) {
    return (
      <div className="container page-state">
        <div className="state-box error">
          <p>{error || 'Manga not found'}</p>
          <Link className="btn btn-outline" to="/">
            Back to catalog
          </Link>
        </div>
      </div>
    );
  }

  const title = displayTitle(manga.attributes);
  const cover = coverUrl(id, getCoverFileName(manga));

  return (
    <div className="reader-view">
      <div className="reader-progress" style={{ width: `${progress}%` }} />
      <div className="reader-bar">
        <Link className="reader-back" to={`/title/${id}`} title="Back to chapters">
          <ArrowLeft size={18} />
        </Link>
        <div className="reader-heading">
          <span className="reader-title">{title}</span>
          <span className="reader-sub">Chapter {current?.attributes.chapter || target}</span>
        </div>
        <div className="reader-controls">
          <select
            value={current?.id || ''}
            onChange={(e) => {
              const ch = chapters.find((c) => c.id === e.target.value);
              if (ch) navigate(`/read/${id}/${encodeURIComponent(ch.attributes.chapter || '0')}`);
            }}
            aria-label="Jump to chapter"
          >
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                Ch {ch.attributes.chapter || '—'}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="quality-btn"
            onClick={() => setQuality((q) => (q === 'saver' ? 'high' : 'saver'))}
            title="Toggle image quality"
          >
            <Settings2 size={16} /> {quality === 'high' ? 'HD' : 'SD'}
          </button>
        </div>
      </div>

      <div className="reader-stage">
        {error ? (
          <div className="state-box error">
            <p>Could not load pages: {error}</p>
            <button type="button" className="btn btn-primary" onClick={() => setRetry((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : images.length ? (
          <div className="reader-pages">
            {images.map((src, i) => (
              <img key={src} src={src} alt={`${title} chapter ${current?.attributes.chapter || target} page ${i + 1}`} loading={i < 2 ? 'eager' : 'lazy'} />
            ))}
          </div>
        ) : !current ? (
          <div className="state-box">
            <p>No chapters with pages are available in this language. Try another language on the title page.</p>
            <Link className="btn btn-outline" to={`/title/${id}`}>
              Back to chapters
            </Link>
          </div>
        ) : emptyPages ? (
          <div className="state-box">
            <p>This chapter's pages are unavailable on MangaDex.</p>
            <div className="reader-end-actions">
              <button type="button" className="btn btn-outline" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
              {index < chapters.length - 1 && (
                <button type="button" className="btn btn-primary" onClick={() => go(1)}>
                  Next chapter <ChevronRight size={16} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="reader-pages">
            {[0, 1, 2].map((i) => (
              <div key={i} className="reader-skeleton" />
            ))}
          </div>
        )}

        {current && !error && images.length > 0 && (
          <div className="reader-end">
            {cover && <img src={cover} alt="" className="reader-end-cover" />}
            <h3>{current.attributes.title || `Chapter ${current.attributes.chapter}`}</h3>
            <div className="reader-end-actions">
              <button type="button" className="btn btn-outline" onClick={() => go(-1)} disabled={index <= 0}>
                <ChevronLeft size={16} /> Previous
              </button>
              <Link className="btn btn-outline" to={`/title/${id}`}>
                All chapters
              </Link>
              <button type="button" className="btn btn-primary" onClick={() => go(1)} disabled={index >= chapters.length - 1}>
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
