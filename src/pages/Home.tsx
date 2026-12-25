import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Compass, Filter, Search, Sparkles, X } from 'lucide-react';
import { GENRES, cleanDescription, coverUrl, displayTitle, getCoverFileName, getMangaList } from '../api';
import MangaCard from '../components/MangaCard';

const PAGE_SIZE = 24;
const SORTS: [string, string][] = [
  ['popular', 'Popular'],
  ['rating', 'Top Rated'],
  ['latest', 'Latest'],
  ['newest', 'Newest'],
];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [items, setItems] = useState<Awaited<ReturnType<typeof getMangaList>>['data']>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [featured, setFeatured] = useState<Awaited<ReturnType<typeof getMangaList>>['data']>([]);
  const [slide, setSlide] = useState(0);

  const q = params.get('q') || '';
  const sort = params.get('sort') || 'popular';
  const status = params.get('status') || '';
  const demographic = params.get('demographic') || '';
  const rating = params.get('rating') || '';
  const tag = params.get('tag') || '';
  const page = Math.max(0, parseInt(params.get('page') || '0', 10) || 0);

  const updateParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page');
      setParams(next, { replace: true });
    },
    [params, setParams]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== q) updateParam('q', search.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [search, q, updateParam]);

  useEffect(() => {
    getMangaList({ limit: 5, sort: 'popular' })
      .then((res) => setFeatured(res.data || []))
      .catch(() => setFeatured([]));
  }, []);

  useEffect(() => {
    if (!featured.length) return;
    const timer = setInterval(() => setSlide((s) => (s + 1) % featured.length), 7000);
    return () => clearInterval(timer);
  }, [featured.length]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getMangaList({
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      sort,
      title: q || undefined,
      status: status || undefined,
      demographic: demographic || undefined,
      rating: rating || undefined,
      tag: tag || undefined,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data || []);
        setTotal(res.total || 0);
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [page, sort, q, status, demographic, rating, tag]);

  const loadMore = () => {
    setLoadingMore(true);
    getMangaList({
      limit: PAGE_SIZE,
      offset: (page + 1) * PAGE_SIZE,
      sort,
      title: q || undefined,
      status: status || undefined,
      demographic: demographic || undefined,
      rating: rating || undefined,
      tag: tag || undefined,
    })
      .then((res) => {
        setItems((prev) => [...prev, ...(res.data || [])]);
        setTotal(res.total || 0);
        const next = new URLSearchParams(params);
        next.set('page', String(page + 1));
        setParams(next, { replace: true });
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoadingMore(false));
  };

  const hasFilters = Boolean(q || status || demographic || rating || tag || sort !== 'popular');
  const active = featured[slide];
  const activeCover = active ? coverUrl(active.id, getCoverFileName(active), '') : '';

  return (
    <div className="home">
      {active && (
        <section className="hero" style={{ '--hero-cover': `url("${activeCover}")` } as CSSProperties}>
          <div className="hero-backdrop" style={{ backgroundImage: `url("${activeCover}")` }} />
          <div className="hero-content">
            <span className="eyebrow">
              <Sparkles size={14} /> Featured · #{slide + 1} of {featured.length}
            </span>
            <h1>{displayTitle(active.attributes)}</h1>
            <div className="hero-badges">
              <span className={`status-pill status-${active.attributes.status}`}>
                {active.attributes.status}
              </span>
              {active.attributes.year && <span className="chip">{active.attributes.year}</span>}
              {active.attributes.publicationDemographic && (
                <span className="chip capitalize">{active.attributes.publicationDemographic}</span>
              )}
            </div>
            <p className="hero-desc">{cleanDescription(active.attributes.description).slice(0, 260)}…</p>
            <div className="hero-actions">
              <Link className="btn btn-primary" to={`/title/${active.id}`}>
                View Details
              </Link>
            </div>
          </div>
          <div className="hero-arrows">
            <button
              type="button"
              aria-label="Previous featured"
              onClick={() => setSlide((s) => (s - 1 + featured.length) % featured.length)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              aria-label="Next featured"
              onClick={() => setSlide((s) => (s + 1) % featured.length)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="hero-dots">
            {featured.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Show featured ${i + 1}`}
                className={i === slide ? 'active' : ''}
                onClick={() => setSlide(i)}
              />
            ))}
          </div>
        </section>
      )}

      <section className="catalog container">
        <div className="section-title">
          <div>
            <span className="eyebrow">
              <Compass size={14} /> Explore
            </span>
            <h2>All Manga</h2>
          </div>
          <span className="result-count">
            {total ? total.toLocaleString() : '0'} titles found
          </span>
        </div>

        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search thousands of manga by title…"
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
          <div className="sort-tabs">
            {SORTS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={sort === value ? 'active' : ''}
                onClick={() => updateParam('sort', value === 'popular' ? '' : value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-row">
          <span className="filter-label">
            <Filter size={15} /> Filters
          </span>
          <select value={status} onChange={(e) => updateParam('status', e.target.value)} aria-label="Status">
            <option value="">Any status</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
            <option value="hiatus">Hiatus</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select value={demographic} onChange={(e) => updateParam('demographic', e.target.value)} aria-label="Demographic">
            <option value="">Any demographic</option>
            <option value="shounen">Shounen</option>
            <option value="shoujo">Shoujo</option>
            <option value="seinen">Seinen</option>
            <option value="josei">Josei</option>
          </select>
          <select value={rating} onChange={(e) => updateParam('rating', e.target.value)} aria-label="Content rating">
            <option value="">Any rating</option>
            <option value="safe">Safe</option>
            <option value="suggestive">Suggestive</option>
            <option value="erotica">Erotica</option>
          </select>
          <select value={tag} onChange={(e) => updateParam('tag', e.target.value)} aria-label="Genre">
            <option value="">All genres</option>
            {GENRES.map(([name, id]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {hasFilters && (
            <button type="button" className="clear-btn" onClick={() => setParams({}, { replace: true })}>
              Reset
            </button>
          )}
        </div>

        {error && (
          <div className="state-box error">
            <p>Could not load manga: {error}</p>
            <button type="button" className="btn btn-primary" onClick={() => setParams(new URLSearchParams(params))}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="card-grid">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="manga-skeleton">
                <div className="skeleton-poster" />
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ))}
          </div>
        ) : items.length ? (
          <>
            <div className="card-grid">
              {items.map((manga) => (
                <MangaCard key={manga.id} manga={manga} />
              ))}
            </div>
            {items.length < total && (
              <div className="load-more">
                <button type="button" className="btn btn-outline" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? 'Loading…' : 'Load more'}
                </button>
              </div>
            )}
          </>
        ) : !error ? (
          <div className="state-box">
            <p>No manga matched those filters.</p>
            <button type="button" className="btn btn-outline" onClick={() => setParams({}, { replace: true })}>
              Clear filters
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
