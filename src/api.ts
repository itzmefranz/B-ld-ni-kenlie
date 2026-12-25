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

export interface CatalogResponse {
  data: Manga[];
  hasMore: boolean;
  total: number;
  fetchedAt?: string;
}

export interface TitleResponse {
  manga: Manga;
  chapters: Chapter[];
}

export interface PagesResponse {
  images: string[];
}

export const GENRES: [string, string][] = [
  ['Action', 'action'],
  ['Adventure', 'adventure'],
  ['Comedy', 'comedy'],
  ['Drama', 'drama'],
  ['Fantasy', 'fantasy'],
  ['Harem', 'harem'],
  ['Historical', 'historical'],
  ['Horror', 'horror'],
  ['Isekai', 'isekai'],
  ['Josei', 'josei'],
  ['Mecha', 'mecha'],
  ['Mystery', 'mystery'],
  ['Romance', 'romance'],
  ['Sci-Fi', 'sci-fi'],
  ['Seinen', 'seinen'],
  ['Shoujo', 'shoujo'],
  ['Shounen', 'shounen'],
  ['Slice of Life', 'slice-of-life'],
  ['Sports', 'sports'],
  ['Supernatural', 'supernatural'],
  ['Thriller', 'thriller'],
  ['Tragedy', 'tragedy'],
];

async function api<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.error || detail;
    } catch {
      // non-JSON error body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function getCatalog(options: { q?: string; genre?: string; page?: number } = {}): Promise<CatalogResponse> {
  const params = new URLSearchParams();
  if (options.q) params.set('q', options.q);
  if (options.genre) params.set('genre', options.genre);
  if (options.page) params.set('page', String(options.page));
  return api(`/api/catalog?${params.toString()}`);
}

export function getUpdates(): Promise<CatalogResponse> {
  return api('/api/updates');
}

export function getTitle(id: string): Promise<TitleResponse> {
  return api(`/api/title/${encodeURIComponent(id)}`);
}

export function getPages(chapterId: string): Promise<PagesResponse> {
  return api(`/api/pages/${encodeURIComponent(chapterId)}`);
}

export function lastReadKey(id: string): string {
  return `mangaverse:last:${id}`;
}

export function chapterNumber(chapter: string): number {
  return parseFloat(chapter) || 0;
}
