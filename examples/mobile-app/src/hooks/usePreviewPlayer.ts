import React from 'react';
import { Alert } from 'react-native';
import { audioPreview } from '../services/audioPreview';
import {
    getCachedPreviewUrl,
    makePreviewCacheKey,
    PreviewQuery,
    resolvePreviewUrl,
} from '../services/previewResolver';

export interface PlayableTrack extends PreviewQuery {
    id?: string;
}

function getTrackKey(track: PlayableTrack): string {
    return track.id || makePreviewCacheKey(track.name, track.artist);
}

/**
 * Shared hook for playing 30-second track previews with lazy lookup,
 * automatic UI reset on clip end, and per-track loading state.
 */
export function usePreviewPlayer() {
    const [playingUrl, setPlayingUrl] = React.useState<string | null>(() => audioPreview.getPlayingUrl());
    const [loadingKey, setLoadingKey] = React.useState<string | null>(null);

    React.useEffect(() => {
        return audioPreview.subscribe((url) => {
            setPlayingUrl(url);
        });
    }, []);

    const togglePreview = React.useCallback(async (track: PlayableTrack) => {
        const key = getTrackKey(track);
        const currentUrl = audioPreview.getPlayingUrl();

        // If we already know this track's URL and it's currently playing, stop it.
        const knownUrl = getCachedPreviewUrl(track);
        if (knownUrl && currentUrl === knownUrl) {
            await audioPreview.stop();
            return;
        }

        setLoadingKey(key);
        try {
            const url = knownUrl !== undefined ? knownUrl : await resolvePreviewUrl(track);
            if (!url) {
                Alert.alert('No preview available', track.name ? `Couldn't find a preview clip for "${track.name}".` : undefined);
                return;
            }
            if (audioPreview.getPlayingUrl() === url) {
                await audioPreview.stop();
                return;
            }
            await audioPreview.play(url);
        } catch (err) {
            Alert.alert('Playback failed', err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoadingKey((prev) => (prev === key ? null : prev));
        }
    }, []);

    const isTrackPlaying = React.useCallback(
        (track: PlayableTrack) => {
            if (!playingUrl) return false;
            const url = getCachedPreviewUrl(track);
            return !!url && playingUrl === url;
        },
        [playingUrl]
    );

    const isTrackLoading = React.useCallback(
        (track: PlayableTrack) => loadingKey === getTrackKey(track),
        [loadingKey]
    );

    const stop = React.useCallback(async () => {
        await audioPreview.stop();
    }, []);

    return {
        playingUrl,
        loadingKey,
        togglePreview,
        isTrackPlaying,
        isTrackLoading,
        stop,
    };
}

/**
 * Eagerly resolves a single track's preview URL (ideal for visible cards like PairStack).
 */
export function useResolvedPreviewUrl(track: PreviewQuery): {
    url: string | null | undefined;
    resolving: boolean;
} {
    const cacheKey = makePreviewCacheKey(track.name, track.artist);
    const [resolved, setResolved] = React.useState<{ key: string; url: string | null | undefined }>(() => ({
        key: cacheKey,
        url: getCachedPreviewUrl(track),
    }));

    React.useEffect(() => {
        const cached = getCachedPreviewUrl(track);
        if (cached !== undefined) {
            setResolved({ key: cacheKey, url: cached });
            return;
        }
        if (!track.name) {
            setResolved({ key: cacheKey, url: null });
            return;
        }

        let cancelled = false;
        setResolved({ key: cacheKey, url: undefined });
        void resolvePreviewUrl(track).then((url) => {
            if (!cancelled) {
                setResolved({ key: cacheKey, url });
            }
        });
        return () => {
            cancelled = true;
        };
    }, [cacheKey, track.name, track.artist, track.existingUrl]);

    const url = resolved.key === cacheKey ? resolved.url : getCachedPreviewUrl(track);
    return {
        url,
        resolving: url === undefined && !!track.name,
    };
}
