import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '../../theme';

/**
 * Builds a canonical Spotify web/deep link for a track.
 * Uses Spotify's `external_urls.spotify` when available.
 */
export function getSpotifyTrackUrl(trackId?: string, externalUrl?: string): string | null {
    if (externalUrl && /^https:\/\/open\.spotify\.com\//.test(externalUrl)) {
        return externalUrl;
    }
    if (trackId && /^[A-Za-z0-9]{15,30}$/.test(trackId)) {
        return `https://open.spotify.com/track/${trackId}`;
    }
    return null;
}

export async function openOnSpotify(trackId?: string, externalUrl?: string): Promise<void> {
    const url = getSpotifyTrackUrl(trackId, externalUrl);
    if (!url) return;
    try {
        await Linking.openURL(url);
    } catch {
        // Ignore linking errors in restricted environments.
    }
}

interface SpotifyAttributionProps {
    style?: StyleProp<ViewStyle>;
    compact?: boolean;
    onPress?: () => void;
    label?: string;
}

/**
 * Compliant attribution notice for screens displaying Spotify metadata or artwork.
 * Uses Spotify Green strictly for Spotify attribution on dark/black backgrounds.
 */
export function SpotifyAttribution({
    style,
    compact = false,
    onPress,
    label = 'Metadata & artwork provided by Spotify',
}: SpotifyAttributionProps) {
    const content = (
        <View style={[styles.container, compact && styles.compact, style]}>
            <View style={styles.brandMark}>
                <Text style={styles.brandWordmark}>Spotify</Text>
            </View>
            <Text style={styles.text} numberOfLines={1}>
                {label}
            </Text>
        </View>
    );

    if (onPress) {
        return (
            <TouchableOpacity
                onPress={onPress}
                accessibilityRole="link"
                accessibilityLabel={`${label}. Open Spotify.`}
            >
                {content}
            </TouchableOpacity>
        );
    }
    return content;
}

interface OpenSpotifyLinkProps {
    trackId?: string;
    externalUrl?: string;
    label?: 'OPEN SPOTIFY' | 'LISTEN ON SPOTIFY' | 'PLAY ON SPOTIFY';
    style?: StyleProp<ViewStyle>;
}

/**
 * Compliant link back to Spotify for any track displaying Spotify metadata.
 */
export function OpenSpotifyLink({
    trackId,
    externalUrl,
    label = 'OPEN SPOTIFY',
    style,
}: OpenSpotifyLinkProps) {
    const url = getSpotifyTrackUrl(trackId, externalUrl);
    if (!url) return null;

    return (
        <TouchableOpacity
            onPress={(e: any) => {
                if (e?.stopPropagation) e.stopPropagation();
                void openOnSpotify(trackId, externalUrl);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="link"
            accessibilityLabel={label}
            style={[styles.linkBtn, style]}
        >
            <Text style={styles.linkText}>{label}</Text>
        </TouchableOpacity>
    );
}

/**
 * Explicit content badge next to track titles (recommended globally, required in South Korea).
 */
export function ExplicitBadge() {
    return (
        <View style={styles.explicitBadge} accessibilityLabel="Explicit content">
            <Text style={styles.explicitText}>E</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 6,
        paddingHorizontal: 12,
    },
    compact: {
        paddingVertical: 2,
        paddingHorizontal: 8,
    },
    brandMark: {
        minWidth: 70,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 4,
        backgroundColor: '#000000',
        borderWidth: 1,
        borderColor: 'rgba(29, 185, 84, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    brandWordmark: {
        color: theme.colors.spotifyGreen,
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
    text: {
        color: theme.colors.textMuted,
        fontSize: 11,
    },
    linkBtn: {
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: 'rgba(29, 185, 84, 0.5)',
        backgroundColor: '#000000',
        alignSelf: 'flex-start',
    },
    linkText: {
        color: theme.colors.spotifyGreen,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    explicitBadge: {
        backgroundColor: '#3f3f46',
        borderRadius: 3,
        paddingHorizontal: 4,
        paddingVertical: 1,
        marginLeft: 4,
        marginTop: 3,
        alignSelf: 'flex-start',
    },
    explicitText: {
        color: '#f5f6f7',
        fontSize: 9,
        fontWeight: '800',
    },
});
