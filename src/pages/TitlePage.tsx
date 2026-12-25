import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, ExternalLink, Play, Search } from 'lucide-react';
import {
  cleanDescription,
  coverUrl,
  displayTitle,
  getChapters,
  getCoverFileName,
  getManga,
  isReadable,
  lastReadKey,
  type Chapter,
  type Manga,
} from '../api';

export default function TitlePage() {
  const { id = '' } = useParams();
  const [manga, setManga] = useState<Manga | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [totalChapters, setTotalChapters] = useState(0);
  const [offset, setOffset] = useState(0);
  const [language, setLanguage] = useState('en');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setManga(null);
    getManga(id)
      .then((res) => {
        if (!active) return;
        setManga(res.data);
        const langs = res.data.attributes.availableTranslatedLanguages || [];
        if (langs.length && !langs.includes('en')) setLanguage(langs[0]);
        else setLanguage('en');
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!manga) return;
    let active = true;
    setLoadingChapters(true);
    setOffset(0);
    getChapters(id, { language, order, limit: 100 })
      .then((res) => {
        if (!active) return;
        setChapters((res.data || []).filter(isReadable));
        setOffset((res.data || []).length);
        setTotalChapters(res.total || 0);
      })
      .catch(() => active && setChapters([]))
      .finally(() => active && setLoadingChapters(false));
    return () => {
      active = false;
    };
  }, [id, manga, language, order]);

  const loadMoreChapters = () => {
    setLoadingChapters(true);
    getChapters(id, { language, order, limit: 100, offset })
      .then((res) => {
        setChapters((prev) => [...prev, ...(res.data || []).filter(isReadable)]);
        setOffset((prev) => prev + (res.data || []).length);
      })
      .catch(() => undefined)
      .finally(() => setLoadingChapters(false));
  };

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

  const attrs = manga.attributes;
  const title = displayTitle(attrs);
  const cover = coverUrl(id, getCoverFileName(manga));
  const desc = cleanDescription(attrs.description);
  const langs = attrs.availableTranslatedLanguages || [];
  const last = localStorage.getItem(lastReadKey(id));
  const readLink = (chapter: string) => `/read/${id}/${encodeURIComponent(chapter)}`;
  const visibleChapters = chapters.filter((c) =>
    `${c.attributes.chapter || ''} ${c.attributes.title || ''}`.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <div className="detail">
      <div className="detail-backdrop" style={{ backgroundImage: `url("${cover}")` }} />
      <div className="container detail-inner">
        <Link className="back-link" to="/">
          <ArrowLeft size={16} /> All manga
        </Link>

        <div className="detail-hero">
          <div className="detail-cover">
            {cover ? <img src={cover} alt={`${title} cover`} /> : <div className="poster-fallback">{title}</div>}
          </div>
          <div className="detail-meta">
            <span className="eyebrow">Manga Details</span>
            <h1>{title}</h1>
            {attrs.altTitles?.length ? (
              <p className="alt-title">{attrs.altTitles.slice(0, 3).map((t) => Object.values(t)[0]).join(' · ')}</p>
            ) : null}
            <div className="hero-badges">
              {attrs.status && <span className={`status-pill status-${attrs.status}`}>{attrs.status}</span>}
              {attrs.year && <span className="chip">{attrs.year}</span>}
              {attrs.publicationDemographic && (
                <span className="chip capitalize">{attrs.publicationDemographic}</span>
              )}
              {attrs.contentRating && <span className="chip capitalize">{attrs.contentRating}</span>}
              {attrs.originalLanguage && <span className="chip">{attrs.originalLanguage.toUpperCase()}</span>}
            </div>
            {desc && <p className="detail-desc">{desc}</p>}
            {attrs.tags?.length ? (
              <div className="tag-list">
                {attrs.tags.map((tag) => (
                  <span key={tag.id} className="tag-chip">
                    {tag.attributes.name.en || Object.values(tag.attributes.name)[0]}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="hero-actions">
              {chapters.length > 0 && (
                <Link className="btn btn-primary" to={readLink(last && chapters.some((c) => c.attributes.chapter === last) ? last : chapters[0].attributes.chapter || '1')}>
                  <Play size={16} fill="currentColor" />{' '}
                  {last && chapters.some((c) => c.attributes.chapter === last) ? `Continue Ch ${last}` : 'Start Reading'}
                </Link>
              )}
              {attrs.links?.mangadex && (
                <a className="btn btn-outline" href={attrs.links.mangadex} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={15} /> MangaDex
                </a>
              )}
            </div>
          </div>
        </div>

        <section className="chapters-section">
          <div className="section-title">
            <div>
              <span className="eyebrow">
                <BookOpen size={14} /> Read
              </span>
              <h2>Chapters</h2>
            </div>
            <span className="result-count">{chapters.length} readable chapters</span>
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
            <select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language">
              {langs.length ? langs.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>) : <option value="en">EN</option>}
            </select>
            <select value={order} onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')} aria-label="Chapter order">
              <option value="asc">Oldest first</option>
              <option value="desc">Newest first</option>
            </select>
          </div>

          {loadingChapters && !chapters.length ? (
            <div className="chapter-grid">
              {Array.from({ length: 12 }, (_, i) => <div key={i} className="chapter-skeleton" />)}
            </div>
          ) : visibleChapters.length ? (
            <>
              <div className="chapter-grid">
                {visibleChapters.map((ch) => (
                  <Link key={ch.id} className="chapter-card" to={readLink(ch.attributes.chapter || '0')}>
                    <span className="chapter-num">Ch {ch.attributes.chapter || '—'}</span>
                    {ch.attributes.title && <span className="chapter-name">{ch.attributes.title}</span>}
                    <span className="chapter-pages">{ch.attributes.pages} pages</span>
                  </Link>
                ))}
              </div>
              {!filter && offset < totalChapters && (
                <div className="load-more">
                  <button type="button" className="btn btn-outline" onClick={loadMoreChapters} disabled={loadingChapters}>
                    {loadingChapters ? 'Loading…' : 'Load more chapters'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="state-box">
              <p>No chapters available{filter ? ' for that search' : ' in this language'}.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
