import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, ExternalLink, Play, RefreshCw, Search } from 'lucide-react';
import { chapterNumber, getTitle, lastReadKey, type Chapter, type Manga } from '../api';

export default function TitlePage() {
  const { id = '' } = useParams();
  const [manga, setManga] = useState<Manga | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setManga(null);
    setChapters([]);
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
  }, [id, refreshTick]);

  if (loading) {
    return (
      <div className="container page-state">
        <div className="detail-skeleton" />
      </div>
    );
  }

  if (error || !manga) {
    return (
      <div className="container page-state">
        <div className="state-box error">
          <p>Could not load this manga: {error || 'Not found'}</p>
          <Link className="btn btn-outline" to="/">
            Back to catalog
          </Link>
        </div>
      </div>
    );
  }

  const last = localStorage.getItem(lastReadKey(id));
  const readLink = (chapter: string) => `/read/${encodeURIComponent(id)}/${encodeURIComponent(chapter)}`;
  const sorted = [...chapters].sort((a, b) => (chapterNumber(a.chapter) - chapterNumber(b.chapter)) * (order === 'desc' ? -1 : 1));
  const visible = sorted.filter((c) => `${c.chapter} ${c.title}`.toLowerCase().includes(filter.trim().toLowerCase()));
  const continueCh = last && chapters.some((c) => c.chapter === last) ? last : '';

  return (
    <div className="detail">
      <div className="detail-backdrop" style={{ backgroundImage: `url("${manga.coverUrl}")` }} />
      <div className="container detail-inner">
        <Link className="back-link" to="/">
          <ArrowLeft size={16} /> All manga
        </Link>

        <div className="detail-hero">
          <div className="detail-cover">
            {manga.coverUrl ? <img src={manga.coverUrl} alt={`${manga.title} cover`} /> : <div className="poster-fallback">{manga.title}</div>}
          </div>
          <div className="detail-meta">
            <span className="eyebrow">Manga Details</span>
            <h1>{manga.title}</h1>
            <div className="hero-badges">
              {manga.status && <span className={`status-pill status-${manga.status}`}>{manga.status}</span>}
              <span className="chip">{chapters.length} chapters</span>
            </div>
            {manga.description && <p className="detail-desc">{manga.description}</p>}
            {manga.genres.length ? (
              <div className="tag-list">
                {manga.genres.map((g) => (
                  <span key={g} className="tag-chip">{g}</span>
                ))}
              </div>
            ) : null}
            <div className="hero-actions">
              {chapters.length > 0 && (
                <Link className="btn btn-primary" to={readLink(continueCh || sorted[0].chapter)}>
                  <Play size={16} fill="currentColor" /> {continueCh ? `Continue Ch ${continueCh}` : 'Start Reading'}
                </Link>
              )}
              <a className="btn btn-outline" href={manga.sourceUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={15} /> MangaKatana
              </a>
            </div>
          </div>
        </div>

        <section className="chapters-section">
          <div className="section-title">
            <div>
              <span className="eyebrow"><BookOpen size={14} /> Read</span>
              <h2>Chapters</h2>
            </div>
            <span className="result-count">{chapters.length} chapters</span>
          </div>

          <div className="filter-row">
            <div className="search-wrap compact">
              <Search size={15} />
              <input
                type="search"
                placeholder="Find chapter…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Filter chapters"
              />
            </div>
            <select value={order} onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')} aria-label="Chapter order">
              <option value="asc">Oldest first</option>
              <option value="desc">Newest first</option>
            </select>
            <button
              type="button"
              className="clear-btn"
              onClick={() => setRefreshTick((n) => n + 1)}
              disabled={loading}
              title="Check for new chapters"
            >
              <RefreshCw size={14} /> Check updates
            </button>
          </div>

          {visible.length ? (
            <div className="chapter-grid">
              {visible.map((ch) => (
                <Link key={ch.id} className="chapter-card" to={`/read/${encodeURIComponent(id)}/${encodeURIComponent(ch.chapter)}`}>
                  <span className="chapter-num">Ch {ch.chapter}</span>
                  <span className="chapter-name">{ch.title}</span>
                  {ch.date && <span className="chapter-pages">{ch.date}</span>}
                </Link>
              ))}
            </div>
          ) : (
            <div className="state-box">
              <p>{filter ? 'No chapters match that search.' : 'No chapters available for this title.'}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
