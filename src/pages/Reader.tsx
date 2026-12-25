import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { chapterNumber, getPages, getTitle, lastReadKey, type Chapter, type Manga } from '../api';

export default function Reader() {
  const { id = '', chapter: chapterParam = '' } = useParams();
  const navigate = useNavigate();
  const target = decodeURIComponent(chapterParam);

  const [manga, setManga] = useState<Manga | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPages, setLoadingPages] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [retry, setRetry] = useState(0);

  const sorted = [...chapters].sort((a, b) => chapterNumber(a.chapter) - chapterNumber(b.chapter));
  const index = sorted.findIndex((c) => c.chapter === target);
  const current = index >= 0 ? sorted[index] : null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setManga(null);
    setChapters([]);
    setImages([]);
    getTitle(id)
      .then((res) => {
        if (!active) return;
        setManga(res.manga);
        setChapters(res.chapters || []);
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!current) return;
    localStorage.setItem(lastReadKey(id), current.chapter);
    let active = true;
    setLoadingPages(true);
    setError('');
    getPages(current.id)
      .then((res) => active && setImages(res.images || []))
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoadingPages(false));
    return () => {
      active = false;
    };
  }, [current, id, retry]);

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
    if (next >= 0 && next < sorted.length) {
      navigate(`/read/${encodeURIComponent(id)}/${encodeURIComponent(sorted[next].chapter)}`);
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

  return (
    <div className="reader-view">
      <div className="reader-progress" style={{ width: `${progress}%` }} />
      <div className="reader-bar">
        <Link className="reader-back" to={`/title/${encodeURIComponent(id)}`} title="Back to chapters">
          <ArrowLeft size={18} />
        </Link>
        <div className="reader-heading">
          <span className="reader-title">{manga.title}</span>
          <span className="reader-sub">Chapter {current?.chapter || target}</span>
        </div>
        <div className="reader-controls">
          <select
            value={current?.id || ''}
            onChange={(e) => {
              const ch = sorted.find((c) => c.id === e.target.value);
              if (ch) navigate(`/read/${encodeURIComponent(id)}/${encodeURIComponent(ch.chapter)}`);
            }}
            aria-label="Jump to chapter"
          >
            {sorted.map((ch) => (
              <option key={ch.id} value={ch.id}>
                Ch {ch.chapter}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="reader-stage">
        {error ? (
          <div className="state-box error">
            <p>Could not load pages: {error}</p>
            <button type="button" className="btn btn-primary" onClick={() => setRetry((n) => n + 1)}>
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        ) : images.length ? (
          <div className="reader-pages">
            {images.map((src, i) => (
              <img key={src} src={src} alt={`${manga.title} chapter ${target} page ${i + 1}`} loading={i < 2 ? 'eager' : 'lazy'} />
            ))}
          </div>
        ) : loadingPages || !current ? (
          <div className="reader-pages">
            {[0, 1, 2].map((i) => (
              <div key={i} className="reader-skeleton" />
            ))}
          </div>
        ) : (
          <div className="state-box">
            <p>No pages available for this chapter.</p>
            <div className="reader-end-actions">
              <button type="button" className="btn btn-outline" onClick={() => go(-1)} disabled={index <= 0}>
                <ChevronLeft size={16} /> Previous
              </button>
              <button type="button" className="btn btn-primary" onClick={() => go(1)} disabled={index >= sorted.length - 1}>
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {!error && images.length > 0 && (
          <div className="reader-end">
            {manga.coverUrl && <img src={manga.coverUrl} alt="" className="reader-end-cover" />}
            <h3>{current?.title || `Chapter ${target}`}</h3>
            <div className="reader-end-actions">
              <button type="button" className="btn btn-outline" onClick={() => go(-1)} disabled={index <= 0}>
                <ChevronLeft size={16} /> Previous
              </button>
              <Link className="btn btn-outline" to={`/title/${encodeURIComponent(id)}`}>
                All chapters
              </Link>
              <button type="button" className="btn btn-primary" onClick={() => go(1)} disabled={index >= sorted.length - 1}>
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
