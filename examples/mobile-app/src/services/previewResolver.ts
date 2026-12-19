import { Platform } from 'react-native';
import { StorageService } from './storage';

const CACHE_STORAGE_KEY = 'preview_url_cache_v1';
const MAX_CACHE_ENTRIES = 300;
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MISS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface CacheEntry {
    url: string | null;
    ts: number;
}

export interface PreviewQuery {
    name?: string;
    artist?: string;
    existingUrl?: string | null;
}

let memoryCache: Map<string, CacheEntry> | null = null;
const inFlight = new Map<string, Promise<string | null>>();

function normalizeText(value?: string): string {
    if (!value) return '';
    return value
        .toLowerCase()
        // Drop parenthetical decorations like "(feat. X)", "(Remastered 2020)"
        .replace(/\s*\([^)]*\)/g, '')
        .replace(/\s*\[[^\]]*\]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function makePreviewCacheKey(name?: string, artist?: string): string {
    return `${normalizeText(name)}::${normalizeText(artist)}`;
}

function getCache(): Map<string, CacheEntry> {
    if (memoryCache) return memoryCache;
    const raw = StorageService.getJSON<Record<string, CacheEntry>>(CACHE_STORAGE_KEY);
    const map = new Map<string, CacheEntry>();
    if (raw && typeof raw === 'object') {
        const now = Date.now();
        for (const [k, entry] of Object.entries(raw)) {
            if (!entry || typeof entry.ts !== 'number') continue;
            const ttl = entry.url ? HIT_TTL_MS : MISS_TTL_MS;
            if (now - entry.ts < ttl) {
                map.set(k, { url: entry.url ?? null, ts: entry.ts });
            }
        }
    }
    memoryCache = map;
    return map;
}

function persistCache(map: Map<string, CacheEntry>) {
    // Evict oldest entries if cache grows past limit.
    while (map.size > MAX_CACHE_ENTRIES) {
        const oldestKey = map.keys().next().value;
        if (oldestKey === undefined) break;
        map.delete(oldestKey);
    }
    const obj: Record<string, CacheEntry> = {};
    map.forEach((value, key) => {
        obj[key] = value;
    });
    StorageService.setJSON(CACHE_STORAGE_KEY, obj);
}

function setCached(key: string, url: string | null) {
    const cache = getCache();
    // Delete first so re-insertion refreshes LRU order.
    cache.delete(key);
    cache.set(key, { url, ts: Date.now() });
    persistCache(cache);
}

function getValidCached(key: string): string | null | undefined {
    const cache = getCache();
    const entry = cache.get(key);
    if (!entry) return undefined;
    const ttl = entry.url ? HIT_TTL_MS : MISS_TTL_MS;
    if (Date.now() - entry.ts >= ttl) {
        cache.delete(key);
        return undefined;
    }
    return entry.url;
}

function scoreCandidate(
    targetName: string,
    targetArtist: string,
    candidateName: string,
    candidateArtist: string
): number {
    const nName = normalizeText(candidateName);
    const nArtist = normalizeText(candidateArtist);
    let score = 0;

    if (targetName && nName) {
        if (nName === targetName) score += 100;
        else if (nName.includes(targetName) || targetName.includes(nName)) score += 50;
    }

    if (targetArtist && nArtist) {
        if (nArtist === targetArtist) score += 80;
        else if (nArtist.includes(targetArtist) || targetArtist.includes(nArtist)) score += 40;
    }

    // Penalize obvious non-original mismatches when searching for an original.
    if (!targetName.includes('karaoke') && nName.includes('karaoke')) score -= 60;
    if (!targetName.includes('tribute') && nName.includes('tribute')) score -= 50;
    if (!targetName.includes('instrumental') && nName.includes('instrumental')) score -= 30;
    if (!targetName.includes('live') && nName.includes('live')) score -= 15;

    return score;
}

async function fetchItunesPreview(name: string, artist?: string): Promise<string | null> {
    const term = [name, artist].filter(Boolean).join(' ').trim();
    if (!term) return null;

    const params = new URLSearchParams({
        term,
        entity: 'song',
        limit: '5',
    });

    const response = await fetch(`https://itunes.apple.com/search?${params.toString()}`);
    if (!response.ok) return null;

    const data = await response.json();
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    const withPreview = results.filter((r) => typeof r?.previewUrl === 'string' && r.previewUrl.length > 0);
    if (withPreview.length === 0) return null;

    const targetName = normalizeText(name);
    const targetArtist = normalizeText(artist);

    let best = withPreview[0];
    let bestScore = scoreCandidate(targetName, targetArtist, best.trackName ?? '', best.artistName ?? '');

    for (let i = 1; i < withPreview.length; i++) {
        const candidate = withPreview[i];
        const score = scoreCandidate(targetName, targetArtist, candidate.trackName ?? '', candidate.artistName ?? '');
        if (score > bestScore) {
            best = candidate;
            bestScore = score;
        }
    }

    // Require at least a partial title match if we searched with a title.
    if (targetName && bestScore < 40) return null;
    return best.previewUrl as string;
}

async function fetchDeezerPreview(name: string, artist?: string): Promise<string | null> {
    // Deezer's public API does not send CORS headers for browser origins.
    if (Platform.OS === 'web') return null;

    const queryParts: string[] = [];
    if (artist) queryParts.push(`artist:"${artist}"`);
    queryParts.push(`track:"${name}"`);
    const params = new URLSearchParams({
        q: queryParts.join(' '),
        limit: '5',
    });

    const response = await fetch(`https://api.deezer.com/search?${params.toString()}`);
    if (!response.ok) return null;

    const data = await response.json();
    const results: any[] = Array.isArray(data?.data) ? data.data : [];
    const withPreview = results.filter((r) => typeof r?.preview === 'string' && r.preview.length > 0);
    if (withPreview.length === 0) return null;

    const targetName = normalizeText(name);
    const targetArtist = normalizeText(artist);

    let best = withPreview[0];
    let bestScore = scoreCandidate(targetName, targetArtist, best.title ?? '', best.artist?.name ?? '');

    for (let i = 1; i < withPreview.length; i++) {
        const candidate = withPreview[i];
        const score = scoreCandidate(targetName, targetArtist, candidate.title ?? '', candidate.artist?.name ?? '');
        if (score > bestScore) {
            best = candidate;
            bestScore = score;
        }
    }

    if (targetName && bestScore < 40) return null;
    return best.preview as string;
}

/**
 * Synchronous cache lookup for UI rendering.
 * Returns `undefined` when not yet resolved, `null` when previously looked up with no match.
 */
export function getCachedPreviewUrl(query: PreviewQuery): string | null | undefined {
    if (query.existingUrl) return query.existingUrl;
    if (!query.name) return null;
    return getValidCached(makePreviewCacheKey(query.name, query.artist));
}

/**
 * Resolves a 30-second audio preview URL using:
 * 1. Existing URL (e.g., from Spotify if provided)
 * 2. Persistent + in-memory cache
 * 3. iTunes Search API (web + native, CORS open)
 * 4. Deezer public API fallback (native only, since web lacks CORS headers)
 */
export async function resolvePreviewUrl(query: PreviewQuery): Promise<string | null> {
    if (query.existingUrl) return query.existingUrl;
    const name = query.name?.trim();
    if (!name) return null;

    const key = makePreviewCacheKey(name, query.artist);
    const cached = getValidCached(key);
    if (cached !== undefined) return cached;

    const existingPromise = inFlight.get(key);
    if (existingPromise) return existingPromise;

    const promise = (async () => {
        try {
            const itunesUrl = await fetchItunesPreview(name, query.artist);
            if (itunesUrl) {
                setCached(key, itunesUrl);
                return itunesUrl;
            }

            const deezerUrl = await fetchDeezerPreview(name, query.artist);
            if (deezerUrl) {
                setCached(key, deezerUrl);
                return deezerUrl;
            }

            setCached(key, null);
            return null;
        } catch {
            // Do not cache transient network failures as permanent misses.
            return null;
        } finally {
            inFlight.delete(key);
        }
    })();

    inFlight.set(key, promise);
    return promise;
}

export function clearPreviewCache(): void {
    memoryCache = new Map();
    inFlight.clear();
    StorageService.delete(CACHE_STORAGE_KEY);
}
