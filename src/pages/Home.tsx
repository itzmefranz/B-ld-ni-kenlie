import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Compass, Filter, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { GENRES, getCatalog, getUpdates, type Manga } from '../api';
import MangaCard from '../components/MangaCard';

export default function Home() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [items, setItems] = useState<Manga[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [featured, setFeatured] = useState<Manga[]>([]);
  const [slide, setSlide] = useState(0);
  const [view, setView] = useState<'browse' | 'updates'>(params.get('view') === 'updates' ? 'updates' : 'browse');
  const [updates, setUpdates] = useState<Manga[]>([]);
  const [fetchedAt, setFetchedAt] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const q = params.get('q') || '';
  const genre = params.get('genre') || '';
  const status = params.get('status') || '';
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== q) updateParam('q', search.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [search, q]);

  useEffect(() => {
    getCatalog({ page: 1 })
      .then((res) => setFeatured((res.data || []).slice(0, 5)))
      .catch(() => setFeatured([]));
  }, []);

  useEffect(() => {
    if (!featured.length) return;
    const timer = setInterval(() => setSlide((s) => (s + 1) % featured.length), 7000);
    return () => clearInterval(timer);
  }, [featured.length]);

  useEffect(() => {
    setView(params.get('view') === 'updates' ? 'updates' : 'browse');
  }, [params]);

  const loadUpdates = (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    getUpdates()
      .then((res) => {
        setUpdates(res.data || []);
        setFetchedAt(res.fetchedAt ? new Date(res.fetchedAt).toLocaleTimeString() : new Date().toLocaleTimeString());
        setError('');
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    if (view !== 'updates') return;
    loadUpdates();
  }, [view]);

  useEffect(() => {
    let active = true;
    if (view === 'updates') return;
    setLoading(true);
    setError('');
    getCatalog({ q: q || undefined, genre: genre || undefined, page })
      .then((res) => {
        if (!active) return;
        setItems((prev) => (page > 1 ? [...prev, ...(res.data || [])] : res.data || []));
        setHasMore(Boolean(res.hasMore));
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [q, genre, page, view]);

  const loadMore = () => {
    setLoadingMore(true);
    getCatalog({ q: q || undefined, genre: genre || undefined, page: page + 1 })
      .then((res) => {
        setItems((prev) => [...prev, ...(res.data || [])]);
        setHasMore(Boolean(res.hasMore));
        const next = new URLSearchParams(params);
        next.set('page', String(page + 1));
        setParams(next, { replace: true });
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoadingMore(false));
  };

  const hasFilters = Boolean(q || genre || status);
  const visible = status ? items.filter((m) => m.status.toLowerCase() === status) : items;
  const active = featured[slide];

  return (
    <div className="home">
      {active && (
        <section className="hero">
          <div className="hero-backdrop" style={{ backgroundImage: `url("${active.coverUrl}")` }} />
          <div className="hero-content">
            <span className="eyebrow">
              <Sparkles size={14} /> Featured · #{slide + 1} of {featured.length}
            </span>
            <h1>{active.title}</h1>
            <div className="hero-badges">
              <span className={`status-pill status-${active.status}`}>{active.status}</span>
              {active.genres.slice(0, 3).map((g) => (
                <span key={g} className="chip">{g}</span>
              ))}
            </div>
            <p className="hero-desc">{active.description.slice(0, 260)}{active.description.length > 260 ? '…' : ''}</p>
            <div className="hero-actions">
              <Link className="btn btn-primary" to={`/title/${encodeURIComponent(active.id)}`}>
                View Details
              </Link>
            </div>
          </div>
          <div className="hero-arrows">
            <button type="button" aria-label="Previous featured" onClick={() => setSlide((s) => (s - 1 + featured.length) % featured.length)}>
              <ChevronLeft size={18} />
            </button>
            <button type="button" aria-label="Next featured" onClick={() => setSlide((s) => (s + 1) % featured.length)}>
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="hero-dots">
            {featured.map((item, i) => (
              <button key={item.id} type="button" aria-label={`Show featured ${i + 1}`} className={i === slide ? 'active' : ''} onClick={() => setSlide(i)} />
            ))}
          </div>
        </section>
      )}

      <section className="catalog container">
        <div className="section-title">
          <div>
            <span className="eyebrow"><Compass size={14} /> Explore</span>
            <h2>
              {view === 'updates'
                ? 'Latest Updates'
                : q ? `Results for “${q}”` : genre ? `${GENRES.find(([_, s]) => s === genre)?.[0] || genre} Manga` : 'All Manga'}
            </h2>
          </div>
          <div className="section-actions">
            {fetchedAt && view === 'updates' && <span className="result-count">Checked {fetchedAt}</span>}
            <button type="button" className="btn btn-outline refresh-btn" onClick={() => loadUpdates(true)} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <div className="sort-tabs">
            <button type="button" className={view === 'browse' ? 'active' : ''} onClick={() => updateParam('view', '')}>
              Browse
            </button>
            <button type="button" className={view === 'updates' ? 'active' : ''} onClick={() => updateParam('view', 'updates')}>
              Latest Updates
            </button>
          </div>
          <div className="search-wrap">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search manga by title…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search manga"
            />
            {search && (
              <button type="button" className="icon-clear" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {view === 'browse' && <div className="filter-row">
          <span className="filter-label"><Filter size={15} /> Filters</span>
          <select value={genre} onChange={(e) => updateParam('genre', e.target.value)} aria-label="Genre">
            <option value="">All genres</option>
            {GENRES.map(([name, slug]) => (
              <option key={slug} value={slug}>{name}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => updateParam('status', e.target.value)} aria-label="Status">
            <option value="">Any status</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
          </select>
          {hasFilters && (
            <button type="button" className="clear-btn" onClick={() => setParams({}, { replace: true })}>
              Reset
            </button>
          )}
        </div>}

        {error && (
          <div className="state-box error">
            <p>Could not load manga: {error}</p>
            <button type="button" className="btn btn-primary" onClick={() => setParams(new URLSearchParams(params))}>
              Retry
            </button>
          </div>
        )}

        {view === 'updates' ? (
          updates.length ? (
            <div className="card-grid">
              {updates.map((manga) => (
                <MangaCard key={manga.id} manga={manga} />
              ))}
            </div>
          ) : !error ? (
            <div className="state-box"><p>Loading latest updates…</p></div>
          ) : null
        ) : loading ? (
          <div className="card-grid">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="manga-skeleton">
                <div className="skeleton-poster" />
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ))}
          </div>
        ) : visible.length ? (
          <>
            <div className="card-grid">
              {visible.map((manga) => (
                <MangaCard key={manga.id} manga={manga} />
              ))}
            </div>
            {hasMore && (
              <div className="load-more">
                <button type="button" className="btn btn-outline" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? 'Loading…' : 'Load more'}
                </button>
              </div>
            )}
          </>
        ) : !error ? (
          <div className="state-box">
            <p>No manga found for those filters.</p>
            <button type="button" className="btn btn-outline" onClick={() => setParams({}, { replace: true })}>
              Clear filters
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
