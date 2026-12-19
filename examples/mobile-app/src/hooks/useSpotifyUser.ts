import React from 'react';
import { useSpotifyAuth } from '../services/spotifyAuth';
import { SpotifyService } from '../services/spotify';

export interface SpotifyProfile {
    id: string;
    displayName: string;
    email?: string;
    avatarUrl?: string;
}

export function useSpotifyUser() {
    const { token } = useSpotifyAuth();
    const [userId, setUserId] = React.useState<string | null>(null);
    const [profile, setProfile] = React.useState<SpotifyProfile | null>(null);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);
    const [attempt, setAttempt] = React.useState(0);

    React.useEffect(() => {
        if (!token) {
            setUserId(null);
            setProfile(null);
            setError(null);
            setLoading(false);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError(null);
        SpotifyService.getCurrentUser()
            .then((u: { id?: string; display_name?: string; email?: string; images?: Array<{ url?: string }> }) => {
                if (cancelled) return;
                const id = u?.id ?? null;
                setUserId(id);
                setProfile(
                    id
                        ? {
                              id,
                              displayName: u.display_name || id,
                              email: u.email,
                              avatarUrl: u.images?.[0]?.url,
                          }
                        : null
                );
            })
            .catch(() => {
                if (!cancelled) {
                    setUserId(null);
                    setProfile(null);
                    setError('Could not load your Spotify profile.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, [token, attempt]);

    const refetch = () => setAttempt((a) => a + 1);

    return { userId, profile, loading, error, refetch };
}
