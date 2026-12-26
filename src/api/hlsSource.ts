import type { EpisodeItem, MovieDetail } from '../types/movie';

// KKPhim public API: returns direct HLS (.m3u8) links with CORS enabled,
// which lets us play with our own <video> element and sync playback in Watch Party.
const HLS_API_BASE = 'https://phimapi.com';

export interface HlsEpisode {
  name: string;
  slug: string;
  m3u8: string;
}

export interface HlsServer {
  server_name: string;
  items: HlsEpisode[];
}

interface KkEpisode {
  name?: string;
  slug?: string;
  link_m3u8?: string;
}

interface KkDetailResponse {
  status?: boolean;
  movie?: {
    year?: number | string;
    tmdb?: { id?: string | number | null; season?: number | null };
  };
  episodes?: { server_name?: string; server_data?: KkEpisode[] }[];
}

interface KkSearchItem {
  slug: string;
  name?: string;
  origin_name?: string;
  year?: number | string;
  tmdb?: { id?: string | number | null; season?: number | null };
}

interface ResolvedDetail {
  servers: HlsServer[];
  tmdbId: string | null;
  season: number | null;
  year: string | null;
}

const cache = new Map<string, HlsServer[] | null>();

function normalizeTitle(value: string | undefined | null): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function episodeKey(value: string | undefined | null): string {
  const s = (value || '').toLowerCase();
  if (s.includes('full')) return 'full';
  const match = s.match(/\d+/);
  return match ? String(parseInt(match[0], 10)) : s.trim();
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchDetail(slug: string): Promise<ResolvedDetail | null> {
  const data = await fetchJson<KkDetailResponse>(`${HLS_API_BASE}/phim/${encodeURIComponent(slug)}`);
  if (!data || !data.status || !Array.isArray(data.episodes)) return null;

  const servers: HlsServer[] = data.episodes
    .map((server) => ({
      server_name: server.server_name || 'HLS',
      items: (server.server_data || [])
        .filter((ep): ep is Required<Pick<KkEpisode, 'link_m3u8'>> & KkEpisode => Boolean(ep.link_m3u8))
        .map((ep) => ({
          name: ep.name || '',
          slug: ep.slug || '',
          m3u8: ep.link_m3u8 as string,
        })),
    }))
    .filter((server) => server.items.length > 0);

  if (servers.length === 0) return null;

  return {
    servers,
    tmdbId: data.movie?.tmdb?.id != null ? String(data.movie.tmdb.id) : null,
    season: data.movie?.tmdb?.season ?? null,
    year: data.movie?.year != null ? String(data.movie.year) : null,
  };
}

function isSameMovie(detail: ResolvedDetail, movie: MovieDetail): boolean {
  const movieTmdb = movie.tmdb?.id != null ? String(movie.tmdb.id) : null;
  if (movieTmdb && detail.tmdbId) {
    return (
      movieTmdb === detail.tmdbId &&
      (movie.tmdb?.season ?? null) === (detail.season ?? null)
    );
  }
  if (detail.year && movie.year) {
    return String(movie.year) === detail.year;
  }
  return true;
}

function isCandidateMatch(item: KkSearchItem, movie: MovieDetail): boolean {
  const movieTmdb = movie.tmdb?.id != null ? String(movie.tmdb.id) : null;
  const itemTmdb = item.tmdb?.id != null ? String(item.tmdb.id) : null;
  if (movieTmdb && itemTmdb) {
    return (
      movieTmdb === itemTmdb && (movie.tmdb?.season ?? null) === (item.tmdb?.season ?? null)
    );
  }
  const sameYear = !movie.year || !item.year || String(movie.year) === String(item.year);
  const sameName =
    normalizeTitle(item.origin_name) === normalizeTitle(movie.original_name) ||
    normalizeTitle(item.name) === normalizeTitle(movie.name);
  return sameYear && sameName;
}

/** Find direct HLS servers for a movie from the catalog (null if unavailable). */
export async function findHlsServers(movie: MovieDetail): Promise<HlsServer[] | null> {
  if (cache.has(movie.slug)) return cache.get(movie.slug) ?? null;

  let result: HlsServer[] | null = null;

  const direct = await fetchDetail(movie.slug);
  if (direct && isSameMovie(direct, movie)) {
    result = direct.servers;
  } else {
    const keywords = Array.from(
      new Set([movie.original_name, movie.name].filter((k): k is string => Boolean(k && k.trim())))
    );
    for (const keyword of keywords) {
      const search = await fetchJson<{ data?: { items?: KkSearchItem[] } }>(
        `${HLS_API_BASE}/v1/api/tim-kiem?keyword=${encodeURIComponent(keyword)}&limit=10`
      );
      const candidates = (search?.data?.items || []).filter((item) => isCandidateMatch(item, movie));
      for (const candidate of candidates.slice(0, 3)) {
        const detail = await fetchDetail(candidate.slug);
        if (detail) {
          result = detail.servers;
          break;
        }
      }
      if (result) break;
    }
  }

  cache.set(movie.slug, result);
  return result;
}

/** Match the currently selected catalog episode to an HLS episode. */
export function matchHlsEpisode(
  servers: HlsServer[],
  serverIndex: number,
  episode: EpisodeItem,
  totalCatalogEpisodes: number
): HlsEpisode | null {
  const server = servers[Math.min(serverIndex, servers.length - 1)] || servers[0];
  if (!server) return null;

  const key = episodeKey(episode.name || episode.slug);
  const found = server.items.find(
    (item) => episodeKey(item.name) === key || episodeKey(item.slug) === key
  );
  if (found) return found;

  // Single-episode movies (FULL) often use different naming between sources
  if (totalCatalogEpisodes === 1 && server.items.length === 1) return server.items[0];
  return null;
}
