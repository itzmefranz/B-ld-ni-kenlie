export interface Tag {
  id: string;
  type: 'tag';
  attributes: {
    name: Record<string, string>;
    group?: string;
  };
}

export interface Relationship {
  id: string;
  type: string;
  attributes?: {
    fileName?: string;
    name?: Record<string, string>;
  };
}

export interface MangaAttributes {
  title: Record<string, string>;
  altTitles?: Record<string, string>[];
  description?: Record<string, string>;
  status?: string;
  year?: number | null;
  contentRating?: string;
  publicationDemographic?: string | null;
  originalLanguage?: string;
  availableTranslatedLanguages?: string[];
  tags?: Tag[];
  links?: Record<string, string>;
}

export interface Manga {
  id: string;
  attributes: MangaAttributes;
  relationships?: Relationship[];
}

export interface ChapterAttributes {
  chapter: string | null;
  title: string | null;
  pages: number;
  publishAt: string;
  translatedLanguage?: string;
  volume?: string | null;
}

export interface Chapter {
  id: string;
  attributes: ChapterAttributes;
}

export interface ListResponse<T> {
  result: string;
  data: T[];
  total: number;
  limit: number;
  offset: number;
  errors?: { detail?: string }[];
}

export interface SingleResponse<T> {
  result: string;
  data: T;
  errors?: { detail?: string }[];
}

export interface AtHomeResponse {
  result: string;
  baseUrl: string;
  chapter: {
    hash: string;
    data: string[];
    dataSaver: string[];
  };
}

export interface Filters {
  limit?: number;
  offset?: number;
  sort?: string;
  title?: string;
  status?: string;
  demographic?: string;
  rating?: string;
  tag?: string;
}

export interface ChapterOptions {
  language?: string;
  limit?: number;
  offset?: number;
  order?: 'asc' | 'desc';
  chapter?: string;
}

export const GENRES: [string, string][] = [
  ['Action', '391b0423-d847-456f-aff0-8b0cfc03066b'],
  ['Adventure', '87cc87cd-a395-47af-b27a-93258283bbc6'],
  ['Comedy', '4d32cc48-9f00-4cca-9b5a-a839f0764984'],
  ['Drama', 'b9af3a63-f058-46de-a9a0-e0c13906197a'],
  ['Fantasy', 'cdc58593-87dd-415e-bbc0-2ec27bf404cc'],
  ["Girls' Love", 'a3c67850-4684-404e-9b7f-c69850ee5da6'],
  ['Historical', '33771934-028e-4cb3-8744-691e866a923e'],
  ['Horror', 'cdad7e68-1419-41dd-bdce-27753074a640'],
  ['Isekai', 'ace04997-f6bd-436e-b261-779182193d3d'],
  ['Mecha', '50880a9d-5440-4732-9afb-8f457127e836'],
  ['Medical', 'c8cbe35b-1b2b-4a3f-9c37-db84c4514856'],
  ['Mystery', 'ee968100-4191-4968-93d3-f82d72be7e46'],
  ['Psychological', '3b60b75c-a2d7-4860-ab56-05f391bb889c'],
  ['Romance', '423e2eae-a7a2-4a8b-ac03-a8351462d71d'],
  ['Sci-Fi', '256c8bd9-4904-4360-bf4f-508a76d67183'],
  ['Slice of Life', 'e5301a23-ebd9-49dd-a0cb-2add944c7fe9'],
  ['Sports', '69964a64-2f90-4d33-beeb-f3ed2875eb4c'],
  ['Thriller', '07251805-a27e-4d59-b488-f0bfbec15168'],
  ['Tragedy', 'f8f62932-27da-4fe4-8ee1-6779a8c5edba'],
];

const COVERS = 'https://uploads.mangadex.org/covers';

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.errors?.[0]?.detail || detail;
    } catch {
      // non-JSON error body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

function params(pairs: Record<string, string | number | string[] | undefined>): string {
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(pairs)) {
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (value !== undefined && value !== '') {
        parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
      }
    }
  }
  return parts.join('&');
}

export function displayTitle(attrs: MangaAttributes): string {
  if (attrs.title?.en) return attrs.title.en;
  const alt = (attrs.altTitles || []).find((t) => t.en);
  if (alt) return alt.en;
  return Object.values(attrs.title || {})[0] || 'Untitled';
}

export function cleanDescription(value?: string | Record<string, string>): string {
  const text = typeof value === 'string' ? value : value?.en || Object.values(value || {})[0] || '';
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[b\]|\[\/b\]|\[i\]|\[\/i\]/g, '')
    .replace(/\[url=[^\]]+\]/g, '')
    .replace(/\[\/url\]/g, '')
    .trim();
}

export function mediaUrl(url: string): string {
  return `/api/media?url=${encodeURIComponent(url)}`;
}

export function coverUrl(id: string, fileName: string, size = '512'): string {
  if (!fileName) return '';
  return mediaUrl(`${COVERS}/${id}/${fileName}${size ? `.${size}.jpg` : ''}`);
}

export function getCoverFileName(manga: Manga): string {
  return manga.relationships?.find((r) => r.type === 'cover_art')?.attributes?.fileName || '';
}

export function getMangaList(filters: Filters = {}): Promise<ListResponse<Manga>> {
  const query = params({
    limit: filters.limit ?? 24,
    offset: filters.offset ?? 0,
    'includes[]': ['cover_art'],
    title: filters.title,
    'status[]': filters.status,
    'publicationDemographic[]': filters.demographic,
    'contentRating[]': filters.rating,
    'includedTags[]': filters.tag,
    'order[followedCount]': filters.sort === 'popular' ? 'desc' : undefined,
    'order[rating]': filters.sort === 'rating' ? 'desc' : undefined,
    'order[latestUploadedChapter]': filters.sort === 'latest' ? 'desc' : undefined,
    'order[createdAt]': filters.sort === 'newest' ? 'desc' : undefined,
  });
  return api(`/manga?${query}`);
}

export function getManga(id: string): Promise<SingleResponse<Manga>> {
  return api(`/manga/${encodeURIComponent(id)}?${params({ 'includes[]': ['cover_art', 'tag'] })}`);
}

export function getChapters(id: string, options: ChapterOptions = {}): Promise<ListResponse<Chapter>> {
  const query = params({
    manga: id,
    'translatedLanguage[]': options.language || 'en',
    limit: options.limit ?? 100,
    offset: options.offset ?? 0,
    chapter: options.chapter,
    'order[chapter]': options.order === 'desc' ? 'desc' : 'asc',
  });
  return api(`/chapter?${query}`);
}

export function getChapterPages(id: string): Promise<AtHomeResponse> {
  return api(`/at-home/server/${encodeURIComponent(id)}`);
}

export function isReadable(chapter: Chapter): boolean {
  return (chapter.attributes.pages ?? 0) > 0;
}

export function lastReadKey(id: string): string {
  return `mangaverse:last:${id}`;
}
