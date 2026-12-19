import React from 'react';
import {
    View,
    Text,
    Image,
    StyleSheet,
    TouchableOpacity,
    Pressable,
    Alert,
    Platform,
    useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ItemMetadata } from '../services/engineManager';
import { usePreviewPlayer, useResolvedPreviewUrl } from '../hooks/usePreviewPlayer';
import { ExplicitBadge, OpenSpotifyLink } from './ui/SpotifyAttribution';
import { theme } from '../theme';

interface PairStackProps {
    itemA: ItemMetadata;
    itemB: ItemMetadata;
    highlightedSide?: 'a' | 'b' | null;
    onSelectA?: () => void;
    onSelectB?: () => void;
    disabled?: boolean;
}

function showFullMetadata(item: ItemMetadata) {
    const details = [
        item.name,
        item.artist ? `Artist: ${item.artist}` : null,
        item.album ? `Album: ${item.album}` : null,
    ]
        .filter(Boolean)
        .join('\n');
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(details);
        return;
    }
    Alert.alert('Track details', details);
}

const TrackCard: React.FC<{
    item: ItemMetadata;
    animKey: string;
    isHighlighted: boolean;
    isDimmed: boolean;
    isPlaying: boolean;
    isLoading: boolean;
    onPlayToggle: (item: ItemMetadata) => void;
    artRadius: number;
}> = ({ item, animKey, isHighlighted, isDimmed, isPlaying, isLoading, onPlayToggle, artRadius }) => {
    const { url: resolvedUrl, resolving } = useResolvedPreviewUrl({
        name: item.name,
        artist: item.artist,
        existingUrl: item.previewUrl,
    });
    const canPreview = !!resolvedUrl || resolving;
    const busy = resolving || isLoading;

    const handlePlay = () => {
        if (busy || !resolvedUrl) return;
        onPlayToggle({ ...item, previewUrl: resolvedUrl });
    };

    const artwork = item.imageUrl ? (
        <Image
            source={{ uri: item.imageUrl }}
            style={[styles.albumArt, { borderRadius: artRadius }]}
        />
    ) : (
        <View style={[styles.albumArtPlaceholder, { borderRadius: artRadius }]} />
    );

    // Tapping the artwork toggles preview playback; interactive controls remain
    // siblings so HTML never renders nested <button>/<a> elements on web.
    return (
        <View style={styles.cardWrapper}>
            <Animated.View
                entering={FadeIn.duration(300)}
                exiting={FadeOut.duration(200)}
                key={animKey}
                style={[
                    styles.card,
                    isHighlighted && styles.cardHighlighted,
                    isPlaying && styles.cardPlaying,
                    isDimmed && styles.cardDimmed,
                ]}
            >
                {canPreview ? (
                    <Pressable
                        onPress={handlePlay}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel={isPlaying ? `Stop preview of ${item.name}` : `Play preview of ${item.name}`}
                        accessibilityState={{ busy, selected: isPlaying }}
                    >
                        {artwork}
                    </Pressable>
                ) : (
                    artwork
                )}

                <View style={styles.trackInfo}>
                    <TouchableOpacity
                        onPress={() => showFullMetadata(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`View full details for ${item.name}`}
                    >
                        <View style={styles.titleRow}>
                            <Text style={styles.trackName} numberOfLines={2}>
                                {item.name}
                            </Text>
                            {item.explicit ? <ExplicitBadge /> : null}
                        </View>
                        <Text style={styles.artistName} numberOfLines={1}>{item.artist ?? '—'}</Text>
                        <Text style={styles.albumName} numberOfLines={1}>{item.album ?? '—'}</Text>
                    </TouchableOpacity>

                    <View style={styles.controlsRow}>
                        <OpenSpotifyLink
                            trackId={item.id}
                            externalUrl={item.externalUrl}
                            label="OPEN SPOTIFY"
                            style={styles.spotifyLink}
                        />
                    </View>
                </View>
            </Animated.View>
        </View>
    );
};

export const PairStack: React.FC<PairStackProps> = ({
    itemA,
    itemB,
    highlightedSide = null,
}) => {
    const { width } = useWindowDimensions();
    const artRadius = theme.artworkRadius(width);
    const { togglePreview, isTrackPlaying, isTrackLoading, stop } = usePreviewPlayer();

    // Stop playback whenever the pair changes or the component unmounts
    React.useEffect(() => {
        void stop();
        return () => {
            void stop();
        };
    }, [itemA.id, itemB.id, stop]);

    const handlePlayToggle = (item: ItemMetadata) => {
        void togglePreview({
            id: item.id,
            name: item.name,
            artist: item.artist,
            existingUrl: item.previewUrl,
        });
    };

    const queryA = { id: itemA.id, name: itemA.name, artist: itemA.artist, existingUrl: itemA.previewUrl };
    const queryB = { id: itemB.id, name: itemB.name, artist: itemB.artist, existingUrl: itemB.previewUrl };

    return (
        <View style={styles.container}>
            <TrackCard
                item={itemA}
                animKey={`a-${itemA.id}`}
                isHighlighted={highlightedSide === 'a'}
                isDimmed={highlightedSide === 'b'}
                isPlaying={isTrackPlaying(queryA)}
                isLoading={isTrackLoading(queryA)}
                onPlayToggle={handlePlayToggle}
                artRadius={artRadius}
            />
            <View style={styles.vsContainer}>
                <Text style={styles.vsText}>VS</Text>
            </View>
            <TrackCard
                item={itemB}
                animKey={`b-${itemB.id}`}
                isHighlighted={highlightedSide === 'b'}
                isDimmed={highlightedSide === 'a'}
                isPlaying={isTrackPlaying(queryB)}
                isLoading={isTrackLoading(queryB)}
                onPlayToggle={handlePlayToggle}
                artRadius={artRadius}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'stretch',
        justifyContent: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 8,
        flexShrink: 0,
    },
    cardWrapper: {
        flex: 1,
        minWidth: 0,
    },
    card: {
        flex: 1,
        backgroundColor: theme.colors.spotifyDark,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: theme.colors.border,
        padding: 10,
        justifyContent: 'space-between',
    },
    cardHighlighted: {
        borderColor: theme.colors.accent,
        borderWidth: 2.5,
    },
    cardPlaying: {
        borderColor: theme.colors.accent,
    },
    cardDimmed: {
        opacity: 0.6,
    },
    albumArt: {
        width: '100%',
        aspectRatio: 1,
    },
    albumArtPlaceholder: {
        width: '100%',
        aspectRatio: 1,
        backgroundColor: '#282828',
    },
    trackInfo: {
        paddingTop: 10,
        flex: 1,
        justifyContent: 'space-between',
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    trackName: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    artistName: {
        color: theme.colors.accent,
        fontSize: 13,
        marginBottom: 2,
    },
    albumName: {
        color: '#B3B3B3',
        fontSize: 12,
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
        gap: 6,
    },
    spotifyLink: {
        alignSelf: 'center',
    },
    vsContainer: {
        justifyContent: 'center',
        alignItems: 'center',
        width: 24,
    },
    vsText: {
        color: theme.colors.textMuted,
        fontSize: 11,
        fontWeight: '700',
    },
});
