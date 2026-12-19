import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Pressable, ActivityIndicator } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ItemMetadata } from '../services/engineManager';
import { usePreviewPlayer, useResolvedPreviewUrl } from '../hooks/usePreviewPlayer';
import { theme } from '../theme';

interface PairStackProps {
    itemA: ItemMetadata;
    itemB: ItemMetadata;
    highlightedSide?: 'a' | 'b' | null;
    onSelectA?: () => void;
    onSelectB?: () => void;
    disabled?: boolean;
}

const TrackCard: React.FC<{
    item: ItemMetadata;
    animKey: string;
    isHighlighted: boolean;
    isDimmed: boolean;
    isPlaying: boolean;
    isLoading: boolean;
    onPlayToggle: (item: ItemMetadata) => void;
    onPress?: () => void;
    disabled?: boolean;
}> = ({ item, animKey, isHighlighted, isDimmed, isPlaying, isLoading, onPlayToggle, onPress, disabled }) => {
    const { url: resolvedUrl, resolving } = useResolvedPreviewUrl({
        name: item.name,
        artist: item.artist,
        existingUrl: item.previewUrl,
    });
    const showPlayBtn = !!resolvedUrl || resolving;
    const busy = resolving || isLoading;

    const handlePlay = () => {
        if (busy || !resolvedUrl) return;
        onPlayToggle({ ...item, previewUrl: resolvedUrl });
    };

    const cardBody = (
        <Animated.View
            entering={FadeIn.duration(300)}
            exiting={FadeOut.duration(200)}
            key={animKey}
            style={[
                styles.card,
                isHighlighted && styles.cardHighlighted,
                isDimmed && styles.cardDimmed,
            ]}
        >
            <View>
                {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.albumArt} />
                ) : (
                    <View style={styles.albumArtPlaceholder} />
                )}
                {showPlayBtn ? (
                    <TouchableOpacity
                        style={[styles.playBtn, isPlaying && styles.playBtnActive]}
                        onPress={(e: any) => {
                            if (e?.stopPropagation) e.stopPropagation();
                            handlePlay();
                        }}
                        disabled={busy}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        accessibilityRole="button"
                        accessibilityLabel={isPlaying ? `Stop preview of ${item.name}` : `Play preview of ${item.name}`}
                    >
                        {busy ? (
                            <ActivityIndicator size="small" color={theme.colors.accentText} />
                        ) : (
                            <Text style={styles.playText}>{isPlaying ? '■' : '▶'}</Text>
                        )}
                    </TouchableOpacity>
                ) : null}
            </View>
            <View style={styles.trackInfo}>
                <Text style={styles.trackName} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.artistName} numberOfLines={1}>{item.artist ?? '—'}</Text>
                <Text style={styles.albumName} numberOfLines={1}>{item.album ?? '—'}</Text>
            </View>
        </Animated.View>
    );

    if (onPress) {
        return (
            <Pressable
                style={styles.cardPressable}
                onPress={onPress}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`Choose ${item.name}${item.artist ? ` by ${item.artist}` : ''}`}
                accessibilityState={{ selected: isHighlighted, disabled: !!disabled }}
            >
                {cardBody}
            </Pressable>
        );
    }

    return <View style={styles.cardPressable}>{cardBody}</View>;
};

export const PairStack: React.FC<PairStackProps> = ({
    itemA,
    itemB,
    highlightedSide = null,
    onSelectA,
    onSelectB,
    disabled,
}) => {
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
                onPress={onSelectA}
                disabled={disabled}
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
                onPress={onSelectB}
                disabled={disabled}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'stretch',
        paddingHorizontal: 12,
        paddingVertical: 16,
        gap: 8,
    },
    cardPressable: {
        flex: 1,
    },
    card: {
        flex: 1,
        backgroundColor: '#191414',
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: theme.colors.border,
        overflow: 'hidden',
    },
    cardHighlighted: {
        borderColor: theme.colors.accent,
        borderWidth: 2.5,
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
    playBtn: {
        position: 'absolute',
        right: 10,
        bottom: 10,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: theme.colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    playBtnActive: {
        backgroundColor: '#FFFFFF',
    },
    playText: {
        color: theme.colors.accentText,
        fontWeight: '800',
        fontSize: 13,
    },
    trackInfo: {
        padding: 12,
        flex: 1,
        justifyContent: 'flex-start',
    },
    trackName: {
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
    vsContainer: {
        justifyContent: 'center',
        alignItems: 'center',
        width: 28,
    },
    vsText: {
        color: '#B3B3B3',
        fontSize: 16,
        fontWeight: '900',
    },
});
