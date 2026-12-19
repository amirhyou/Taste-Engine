import React from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Alert, TextInput, Platform } from 'react-native';
import { SpotifyService } from '../services/spotify';
import { engineManager, ItemMetadata } from '../services/engineManager';
import { sessionManager } from '../services/sessionManager';
import { StorageService } from '../services/storage';
import { Engine } from '@taste-engine/core';
import { ListItem } from '../components/ui/ListItem';
import { Badge } from '../components/ui/Badge';
import { SpotifyAttribution } from '../components/ui/SpotifyAttribution';
import { theme } from '../theme';

interface PlaylistsPageProps {
    token: string | null;
    onSelected: () => void;
    onPreview: (title: string, tracks: ItemMetadata[]) => void;
    onAuthError: () => void;
}

export function PlaylistsPage({ token, onSelected, onPreview, onAuthError }: PlaylistsPageProps) {
    const [owned, setOwned] = React.useState<any[]>([]);
    const [shared, setShared] = React.useState<any[]>([]);
    const [engineMade, setEngineMade] = React.useState<any[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [refreshing, setRefreshing] = React.useState(false);
    const [selecting, setSelecting] = React.useState(false);
    const [loadProgress, setLoadProgress] = React.useState<{ loaded: number; total: number } | null>(null);
    const [targetK, setTargetK] = React.useState(20);
    const [tab, setTab] = React.useState<'owned' | 'shared' | 'engine'>('owned');
    const [searchQuery, setSearchQuery] = React.useState('');
    const [sessionInfo, setSessionInfo] = React.useState<Record<string, { stability: number; k: number }>>({});
    const onAuthErrorRef = React.useRef(onAuthError);
    onAuthErrorRef.current = onAuthError;

    const isAuthError = (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err || '');
        const lower = msg.toLowerCase();
        return (
            lower.includes('unauthorized') ||
            lower.includes('no access token') ||
            lower.includes('expired') ||
            lower.includes('session')
        );
    };

    const loadPlaylists = React.useCallback(async (isRefresh = false) => {
        if (!token) return;
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const user = await SpotifyService.getCurrentUser();
            const data = await SpotifyService.getPlaylists();
            const items = data.items || [];
            const mine = items.filter((p: any) => p.owner?.id === user.id);
            const engine = mine.filter((p: any) => typeof p.name === 'string' && p.name.includes(': Top '));
            const mineNonEngine = mine.filter((p: any) => !engine.includes(p));
            const notMine = items.filter((p: any) => p.owner?.id !== user.id);
            setOwned(mineNonEngine);
            setShared(notMine);
            setEngineMade(engine);

            const all = [...mineNonEngine, ...engine, ...notMine];
            const entries = await Promise.all(
                all.map(async (p: any) => {
                    const meta = sessionManager.getSession(p.id);
                    if (!meta) return null;
                    const snapshot = StorageService.getJSON<any>(`engine_snapshot_${p.id}`);
                    if (!snapshot) return null;
                    try {
                        const e = new Engine();
                        e.loadSnapshot(snapshot);
                        const stability = Math.round((e.status()?.stability || 0) * 100);
                        const k = snapshot.config?.k ?? meta.targetK ?? 0;
                        return [p.id, { stability, k }] as const;
                    } catch {
                        return null;
                    }
                })
            );
            const map: Record<string, { stability: number; k: number }> = {};
            entries.forEach((e) => {
                if (e) map[e[0]] = e[1];
            });
            setSessionInfo(map);
        } catch (err) {
            console.error('[PlaylistsPage] fetch error:', err);
            if (isAuthError(err)) {
                Alert.alert('Spotify disconnected', 'Please reconnect to Spotify.');
                onAuthErrorRef.current();
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [token]);

    React.useEffect(() => {
        if (token) {
            void loadPlaylists(false);
        }
    }, [token, loadPlaylists]);

    const startPlaylistSession = async (playlist: any, forceNew: boolean) => {
        setSelecting(true);
        setLoadProgress({ loaded: 0, total: playlist.tracks?.total ?? playlist.items?.total ?? 0 });
        try {
            const tracks: any[] = [];
            let data = await SpotifyService.getPlaylistTracks(playlist.id);
            const total = typeof data.total === 'number' ? data.total : (playlist.tracks?.total ?? playlist.items?.total ?? 0);
            (data.items || []).forEach((i: any) => { const t = i.track || i.item; if (t && t.id) tracks.push(t); });
            setLoadProgress({ loaded: tracks.length, total: Math.max(total, tracks.length) });
            while (data.next) {
                data = await SpotifyService.getPlaylistTracksPage(data.next);
                (data.items || []).forEach((i: any) => { const t = i.track || i.item; if (t && t.id) tracks.push(t); });
                setLoadProgress({ loaded: tracks.length, total: Math.max(total, tracks.length) });
            }
            if (tracks.length < 2) {
                Alert.alert('Not enough tracks', 'Pick a playlist with at least 2 tracks to rank.');
                return;
            }
            const effectiveK = Math.min(targetK, tracks.length);
            const itemIds = tracks.map((t: any) => t.id);
            const metaList: ItemMetadata[] = tracks.map((t: any) => ({
                id: t.id,
                name: t.name,
                artist: t.artists?.[0]?.name,
                album: t.album?.name,
                imageUrl: t.album?.images?.[0]?.url,
                previewUrl: t.preview_url,
                externalUrl: t.external_urls?.spotify ?? undefined,
                explicit: typeof t.explicit === 'boolean' ? t.explicit : undefined,
            }));
            const metadata: Record<string, ItemMetadata> = {};
            metaList.forEach((item) => {
                metadata[item.id] = item;
            });
            await engineManager.init(playlist.id, itemIds, effectiveK, metadata, forceNew);
            const activeK = engineManager.getEngine().snapshot().config.k;
            sessionManager.registerSession(playlist.id, playlist.name, activeK);
            onSelected();
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to load playlist';
            Alert.alert('Cannot load playlist', msg);
            if (isAuthError(err)) {
                onAuthError();
            }
        } finally {
            setSelecting(false);
            setLoadProgress(null);
        }
    };

    const handleSelect = (playlist: any) => {
        const existing = sessionInfo[playlist.id];
        if (existing) {
            const trackTotal = playlist.tracks?.total ?? playlist.items?.total;
            const nextK = typeof trackTotal === 'number' ? Math.min(targetK, trackTotal) : targetK;
            const message = `"${playlist.name}" already has a saved session (Top ${existing.k}, ${existing.stability}% stable).`;
            if (Platform.OS === 'web') {
                if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
                    const resume = window.confirm(
                        `Saved session found\n\n${message}\n\nPress OK to Resume (Top ${existing.k}) or Cancel to Start Fresh (Top ${nextK}).`
                    );
                    void startPlaylistSession(playlist, !resume);
                } else {
                    void startPlaylistSession(playlist, false);
                }
                return;
            }
            Alert.alert(
                'Saved session found',
                message,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: `Resume (Top ${existing.k})`,
                        onPress: () => void startPlaylistSession(playlist, false),
                    },
                    {
                        text: `Start Fresh (Top ${nextK})`,
                        style: 'destructive',
                        onPress: () => void startPlaylistSession(playlist, true),
                    },
                ]
            );
            return;
        }
        void startPlaylistSession(playlist, false);
    };

    const handlePreview = async (playlist: any) => {
        setSelecting(true);
        setLoadProgress({ loaded: 0, total: playlist.tracks?.total ?? playlist.items?.total ?? 0 });
        try {
            const tracks: any[] = [];
            let data = await SpotifyService.getPlaylistTracks(playlist.id);
            const total = typeof data.total === 'number' ? data.total : (playlist.tracks?.total ?? playlist.items?.total ?? 0);
            (data.items || []).forEach((i: any) => { const t = i.track || i.item; if (t && t.id) tracks.push(t); });
            setLoadProgress({ loaded: tracks.length, total: Math.max(total, tracks.length) });
            while (data.next) {
                data = await SpotifyService.getPlaylistTracksPage(data.next);
                (data.items || []).forEach((i: any) => { const t = i.track || i.item; if (t && t.id) tracks.push(t); });
                setLoadProgress({ loaded: tracks.length, total: Math.max(total, tracks.length) });
            }
            const meta: ItemMetadata[] = tracks.map((t: any) => ({
                id: t.id,
                name: t.name,
                artist: t.artists?.[0]?.name,
                album: t.album?.name,
                imageUrl: t.album?.images?.[0]?.url,
                previewUrl: t.preview_url,
                externalUrl: t.external_urls?.spotify ?? undefined,
                explicit: typeof t.explicit === 'boolean' ? t.explicit : undefined,
            }));
            onPreview(playlist.name || 'Playlist', meta);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to load playlist';
            Alert.alert('Cannot load playlist', msg);
            if (isAuthError(err)) {
                onAuthError();
            }
        } finally {
            setSelecting(false);
            setLoadProgress(null);
        }
    };

    const activeList = React.useMemo(() => {
        const base = tab === 'owned' ? owned : tab === 'shared' ? shared : engineMade;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return base;
        return base.filter((p: any) => {
            const name = String(p.name ?? '').toLowerCase();
            const owner = String(p.owner?.display_name ?? '').toLowerCase();
            return name.includes(q) || owner.includes(q);
        });
    }, [tab, owned, shared, engineMade, searchQuery]);

    if (loading || selecting) {
        const pct = loadProgress && loadProgress.total > 0
            ? Math.min(100, Math.round((loadProgress.loaded / loadProgress.total) * 100))
            : 0;
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={theme.colors.accent} />
                <Text style={styles.text}>
                    {selecting
                        ? (loadProgress && loadProgress.total > 0
                            ? `Loading tracks... ${loadProgress.loaded} / ${loadProgress.total} (${pct}%)`
                            : 'Loading tracks...')
                        : 'Loading your playlists...'}
                </Text>
                {selecting && loadProgress && loadProgress.total > 0 ? (
                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    </View>
                ) : null}
            </View>
        );
    }

    return (
        <View style={{ flex: 1 }}>
            <View style={styles.tabBar} accessibilityRole="tablist">
                {(['owned', 'shared', 'engine'] as const).map(key => {
                    const label = key === 'owned' ? 'Yours' : key === 'shared' ? 'Followed' : 'Engine-made';
                    const active = tab === key;
                    return (
                        <TouchableOpacity
                            key={key}
                            style={styles.tabItem}
                            onPress={() => setTab(key)}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: active }}
                            accessibilityLabel={`${label} playlists`}
                        >
                            <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
                            <View style={[styles.tabIndicator, active && styles.tabIndicatorActive]} />
                        </TouchableOpacity>
                    );
                })}
            </View>

            <View style={styles.searchContainer}>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search playlists..."
                    placeholderTextColor={theme.colors.textMuted}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCapitalize="none"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                    accessibilityLabel="Search playlists"
                />
            </View>

            {tab !== 'engine' && (
                <View style={styles.kPicker}>
                    <Text style={styles.kLabel}>Target: Top {targetK}</Text>
                    <View style={[styles.row, { justifyContent: 'space-around', marginVertical: 10 }]}>
                        {[10, 20, 50, 100].map(k => (
                            <TouchableOpacity
                                key={k}
                                onPress={() => setTargetK(k)}
                                style={[styles.kButton, targetK === k && styles.kButtonActive]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: targetK === k }}
                                accessibilityLabel={`Target Top ${k}`}
                            >
                                <Text style={[styles.kButtonText, targetK === k && styles.kButtonTextActive]}>{k}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            )}

            <FlatList
                data={activeList}
                keyExtractor={(item) => item.id}
                onRefresh={() => void loadPlaylists(true)}
                refreshing={refreshing}
                ListEmptyComponent={
                    <View style={styles.emptyBox}>
                        <Text style={styles.emptyText}>
                            {searchQuery.trim() ? 'No playlists match your search.' : 'No playlists found in this tab.'}
                        </Text>
                    </View>
                }
                ListFooterComponent={<SpotifyAttribution compact style={{ paddingVertical: theme.spacing(4) }} />}
                renderItem={({ item }) => (
                    <ListItem
                        title={item.name}
                        subtitle={
                            item.owner?.display_name
                                ? `by ${item.owner.display_name} · ${item.tracks?.total ?? item.items?.total ?? '?'} tracks`
                                : `${item.tracks?.total ?? item.items?.total ?? '?'} tracks`
                        }
                        imageUrl={item.images?.[0]?.url}
                        onPress={() => {
                            if (tab === 'engine') {
                                handlePreview(item);
                            } else {
                                handleSelect(item);
                            }
                        }}
                        trailing={
                            sessionInfo[item.id] ? (
                                <Badge
                                    label={`Past: ${sessionInfo[item.id].stability}% (Top ${sessionInfo[item.id].k})`}
                                    tone={sessionInfo[item.id].stability >= 90 ? 'success' : 'default'}
                                />
                            ) : undefined
                        }
                    />
                )}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    text: {
        color: theme.colors.textPrimary,
        marginTop: 10,
    },
    progressTrack: {
        width: '70%',
        height: 6,
        backgroundColor: theme.colors.surfaceSubtle,
        borderRadius: 3,
        overflow: 'hidden',
        marginTop: 12,
    },
    progressFill: {
        height: '100%',
        backgroundColor: theme.colors.accent,
        borderRadius: 3,
    },
    tabBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginHorizontal: theme.spacing(3),
        marginBottom: theme.spacing(3),
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: theme.spacing(2),
    },
    tabText: {
        color: theme.colors.textSecondary,
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    tabTextActive: {
        color: theme.colors.accent,
    },
    tabIndicator: {
        marginTop: theme.spacing(1.5),
        height: 2,
        width: '60%',
        backgroundColor: 'transparent',
    },
    tabIndicatorActive: {
        backgroundColor: theme.colors.accent,
    },
    kPicker: {
        paddingHorizontal: theme.spacing(5),
        marginBottom: theme.spacing(2),
    },
    kLabel: {
        color: theme.colors.textPrimary,
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'center',
    },
    row: {
        flexDirection: 'row',
    },
    kButton: {
        paddingVertical: theme.spacing(2),
        paddingHorizontal: theme.spacing(4),
        borderRadius: 20,
        borderWidth: 1,
        borderColor: theme.colors.accent,
    },
    kButtonActive: {
        backgroundColor: theme.colors.accent,
    },
    kButtonText: {
        color: theme.colors.accent,
        fontWeight: 'bold',
    },
    kButtonTextActive: {
        color: theme.colors.accentText,
    },
    searchContainer: {
        paddingHorizontal: theme.spacing(4),
        marginBottom: theme.spacing(3),
    },
    searchInput: {
        height: 40,
        backgroundColor: theme.colors.surfaceSubtle,
        borderRadius: theme.radius.md,
        paddingHorizontal: theme.spacing(3),
        color: theme.colors.textPrimary,
        fontSize: 14,
        borderWidth: 1,
        borderColor: theme.colors.border,
    },
    emptyBox: {
        padding: theme.spacing(8),
        alignItems: 'center',
    },
    emptyText: {
        color: theme.colors.textMuted,
        fontSize: 14,
    },
});
