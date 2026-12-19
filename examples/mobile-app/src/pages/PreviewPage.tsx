import React from 'react';
import { ScrollView, Text, StyleSheet } from 'react-native';
import { ListItem } from '../components/ui/ListItem';
import { OpenSpotifyLink, SpotifyAttribution } from '../components/ui/SpotifyAttribution';
import { ItemMetadata } from '../services/engineManager';
import { usePreviewPlayer } from '../hooks/usePreviewPlayer';
import { theme } from '../theme';

interface PreviewPageProps {
    title: string;
    tracks: ItemMetadata[];
    onBack: () => void;
}

export function PreviewPage({ tracks }: PreviewPageProps) {
    const { togglePreview, isTrackPlaying, stop } = usePreviewPlayer();

    React.useEffect(() => {
        return () => {
            void stop();
        };
    }, [stop]);

    return (
        <ScrollView style={{ paddingHorizontal: theme.spacing(4) }}>
            {tracks.map((t, idx) => {
                const query = {
                    id: t.id,
                    name: t.name,
                    artist: t.artist,
                    existingUrl: t.previewUrl,
                };
                return (
                    <ListItem
                        key={t.id || idx}
                        title={`${idx + 1}. ${t.name}${t.explicit ? ' [E]' : ''}`}
                        subtitle={t.artist || 'Unknown artist'}
                        imageUrl={t.imageUrl}
                        onPlayPress={() => void togglePreview(query)}
                        canPlay={!!(t.previewUrl || t.name)}
                        isPlaying={isTrackPlaying(query)}
                        trailing={<OpenSpotifyLink trackId={t.id} externalUrl={t.externalUrl} />}
                    />
                );
            })}
            {tracks.length === 0 && <Text style={styles.text}>No tracks available.</Text>}
            <SpotifyAttribution compact style={styles.attribution} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    text: {
        color: theme.colors.textPrimary,
        marginTop: theme.spacing(2),
        textAlign: 'center',
    },
    attribution: {
        paddingVertical: theme.spacing(4),
    },
});
