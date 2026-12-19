import React from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Alert, TextInput, TouchableOpacity } from 'react-native';
import { SpotifyService } from '../services/spotify';
import { ListItem } from '../components/ui/ListItem';
import { theme } from '../theme';

export interface TrackMeta {
    name: string;
    artist?: string;
    album?: string;
    imageUrl?: string;
    previewUrl?: string;
    externalUrl?: string;
    explicit?: boolean;
}

export interface PickedPlaylist {
    trackIds: string[];
    trackMeta: Record<string, TrackMeta>;
    playlistName: string;
    imageUrl?: string;
}

interface PlaylistPickerPageProps {
    token: string | null;
    onSelected: (result: PickedPlaylist) => void;
    onAuthError: () => void;
}

const TABS = [
    { key: 'owned', label: 'Yours' },
    { key: 'followed', label: 'Followed' },
] as const;
type TabKey = typeof TABS[number]['key'];

export function PlaylistPickerPage({ token, onSelected, onAuthError }: PlaylistPickerPageProps) {
    const [owned, setOwned] = React.useState<any[]>([]);
    const [followed, setFollowed] = React.useState<any[]>([]);
    const [tab, setTab] = React.useState<TabKey>('owned');
    const [searchQuery, setSearchQuery] = React.useState('');
    const [loading, setLoading] = React.useState(true);
    const [refreshing, setRefreshing] = React.useState(false);
    const [selecting, setSelecting] = React.useState(false);
    const [loadProgress, setLoadProgress] = React.useState<{ loaded: number; total: number } | null>(null);
    const onAuthErrorRef = React.useRef(onAuthError);
    onAuthErrorRef.current = onAuthError;

    const isAuthError = (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err || '');
        const lower = msg.toLowerCase();
        return lower.includes('unauthorized') || lower.includes('no access token') ||
            lower.includes('expired') || lower.includes('session');
    };

    const loadPlaylists = React.useCallback(async (isRefresh = false) => {
        if (!token) return;
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const user = await SpotifyService.getCurrentUser();
            const data = await SpotifyService.getPlaylists();
            const items: any[] = data.items || [];
            setOwned(items.filter((p: any) => p.owner?.id === user.id));
            setFollowed(items.filter((p: any) => p.owner?.id !== user.id));
        } catch (err) {
            if (isAuthError(err)) { Alert.alert('Spotify disconnected', 'Please reconnect.'); onAuthErrorRef.current(); }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [token]);

    React.useEffect(() => {
        if (!token) return;
        void loadPlaylists(false);
    }, [token, loadPlaylists]);

    const handleSelect = async (playlist: any) => {
        setSelecting(true);
        setLoadProgress({ loaded: 0, total: playlist.tracks?.total ?? playlist.items?.total ?? 0 });
        try {
            const tracks: any[] = [];
            let data = await SpotifyService.getPlaylistTracks(playlist.id);
            const total = typeof data.total === 'number' ? data.total : (playlist.tracks?.total ?? playlist.items?.total ?? 0);
            (data.items || []).forEach((i: any) => { const t = i.track || i.item; if (t?.id) tracks.push(t); });
            setLoadProgress({ loaded: tracks.length, total: Math.max(total, tracks.length) });
            while (data.next) {
                data = await SpotifyService.getPlaylistTracksPage(data.next);
                (data.items || []).forEach((i: any) => { const t = i.track || i.item; if (t?.id) tracks.push(t); });
                setLoadProgress({ loaded: tracks.length, total: Math.max(total, tracks.length) });
            }
            if (tracks.length < 2) {
                Alert.alert('Not enough tracks', 'Pick a playlist with at least 2 tracks to create a contest.');
                return;
            }
            const trackMeta: Record<string, TrackMeta> = {};
            tracks.forEach((t: any) => {
                trackMeta[t.id] = {
                    name: t.name ?? 'Unknown Track',
                    artist: t.artists?.[0]?.name,
                    album: t.album?.name,
                    imageUrl: t.album?.images?.[0]?.url,
                    previewUrl: t.preview_url ?? undefined,
                    externalUrl: t.external_urls?.spotify ?? undefined,
                    explicit: typeof t.explicit === 'boolean' ? t.explicit : undefined,
                };
            });
            onSelected({
                trackIds: tracks.map((t: any) => t.id),
                trackMeta,
                playlistName: playlist.name,
                imageUrl: playlist.images?.[0]?.url,
            });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to load playlist';
            Alert.alert('Cannot load playlist', msg);
            if (isAuthError(err)) onAuthError();
        } finally {
            setSelecting(false);
            setLoadProgress(null);
        }
    };

    if (loading || selecting) {
        const pct = loadProgress && loadProgress.total > 0
            ? Math.min(100, Math.round((loadProgress.loaded / loadProgress.total) * 100))
            : 0;
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={theme.colors.accent} />
                <Text style={styles.loadingText}>
                    {selecting
                        ? (loadProgress && loadProgress.total > 0
                            ? `Loading tracks... ${loadProgress.loaded} / ${loadProgress.total} (${pct}%)`
                            : 'Loading tracks...')
                        : 'Loading playlists...'}
                </Text>
                {selecting && loadProgress && loadProgress.total > 0 ? (
                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    </View>
                ) : null}
            </View>
        );
    }

    const baseItems = tab === 'owned' ? owned : followed;
    const q = searchQuery.trim().toLowerCase();
    const items = q
        ? baseItems.filter((p: any) =>
            String(p.name ?? '').toLowerCase().includes(q) ||
            String(p.owner?.display_name ?? '').toLowerCase().includes(q)
        )
        : baseItems;

    return (
        <View style={{ flex: 1 }}>
            <View style={styles.tabBar} accessibilityRole="tablist">
                {TABS.map(({ key, label }) => (
                    <TouchableOpacity
                        key={key}
                        style={styles.tabItem}
                        onPress={() => setTab(key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: tab === key }}
                        accessibilityLabel={`${label} playlists`}
                    >
                        <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
                        <View style={[styles.tabIndicator, tab === key && styles.tabIndicatorActive]} />
                    </TouchableOpacity>
                ))}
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
            {items.length === 0 ? (
                <View style={styles.centered}>
                    <Text style={styles.emptyText}>
                        {q ? 'No playlists match your search.' : 'No playlists found'}
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={items}
                    keyExtractor={(item) => item.id}
                    onRefresh={() => void loadPlaylists(true)}
                    refreshing={refreshing}
                    renderItem={({ item }) => (
                        <ListItem
                            title={item.name}
                            subtitle={
                                item.owner?.display_name
                                    ? `by ${item.owner.display_name} · ${item.tracks?.total ?? item.items?.total ?? '?'} tracks`
                                    : `${item.tracks?.total ?? item.items?.total ?? '?'} tracks`
                            }
                            imageUrl={item.images?.[0]?.url}
                            onPress={() => handleSelect(item)}
                        />
                    )}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: theme.colors.textSecondary, marginTop: theme.spacing(3) },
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
    emptyText: { color: theme.colors.textMuted },
    tabBar: {
        flexDirection: 'row',
        marginHorizontal: theme.spacing(3),
        marginBottom: theme.spacing(3),
    },
    tabItem: { flex: 1, alignItems: 'center', paddingVertical: theme.spacing(2) },
    tabText: { color: theme.colors.textSecondary, fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
    tabTextActive: { color: theme.colors.accent },
    tabIndicator: { marginTop: theme.spacing(1.5), height: 2, width: '60%', backgroundColor: 'transparent' },
    tabIndicatorActive: { backgroundColor: theme.colors.accent },
    searchContainer: { paddingHorizontal: theme.spacing(4), marginBottom: theme.spacing(3) },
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
});
