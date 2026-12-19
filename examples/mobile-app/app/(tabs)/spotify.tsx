import React from 'react';
import { View, Text, StyleSheet, Image, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSpotifyAuth } from '@/src/services/spotifyAuth';
import { SpotifyService } from '@/src/services/spotify';
import { sessionManager } from '@/src/services/sessionManager';
import { engineManager } from '@/src/services/engineManager';
import { Button } from '@/src/components/ui/Button';
import { Screen } from '@/src/components/ui/Screen';
import { theme } from '@/src/theme';

interface SpotifyProfile {
    displayName: string;
    email?: string;
    avatarUrl?: string;
}

export default function SpotifyTab() {
    const { token, promptAsync, logout } = useSpotifyAuth();
    const connected = !!token;
    const [profile, setProfile] = React.useState<SpotifyProfile | null>(null);
    const [sessionCount, setSessionCount] = React.useState(0);

    const refreshSessions = React.useCallback(() => {
        setSessionCount(sessionManager.getAllSessions().length);
    }, []);

    useFocusEffect(React.useCallback(() => {
        refreshSessions();
    }, [refreshSessions]));

    React.useEffect(() => {
        if (!token) {
            setProfile(null);
            return;
        }
        let cancelled = false;
        SpotifyService.getCurrentUser()
            .then((user: any) => {
                if (cancelled || !user) return;
                setProfile({
                    displayName: user.display_name || user.id || 'Spotify User',
                    email: user.email,
                    avatarUrl: user.images?.[0]?.url,
                });
            })
            .catch(() => {
                if (!cancelled) setProfile(null);
            });
        return () => { cancelled = true; };
    }, [token]);

    const handleClearSessions = () => {
        if (sessionCount === 0) return;
        Alert.alert(
            'Clear saved sessions',
            `This will delete all ${sessionCount} saved ranking ${sessionCount === 1 ? 'session' : 'sessions'} stored on this device. Your Spotify playlists will not be affected.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Clear All',
                    style: 'destructive',
                    onPress: async () => {
                        const all = sessionManager.getAllSessions();
                        all.forEach(s => sessionManager.deleteSession(s.playlistId));
                        await engineManager.clearSession();
                        refreshSessions();
                    },
                },
            ]
        );
    };

    return (
        <Screen>
            <View style={styles.header}>
                <Text style={styles.title}>Spotify</Text>
            </View>
            <View style={styles.body}>
                <View style={styles.card}>
                    <View style={styles.statusRow}>
                        {connected && profile?.avatarUrl ? (
                            <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} />
                        ) : (
                            <View style={[styles.dot, connected ? styles.dotOn : styles.dotOff]} />
                        )}
                        <View style={styles.profileTexts}>
                            <Text style={styles.statusText}>
                                {connected
                                    ? (profile?.displayName ?? 'Connected')
                                    : 'Not connected'}
                            </Text>
                            {connected && profile?.email ? (
                                <Text style={styles.emailText} numberOfLines={1}>{profile.email}</Text>
                            ) : null}
                        </View>
                    </View>
                    <Text style={styles.caption}>
                        {connected
                            ? 'Your Spotify account is linked. You can rank playlists and export results.'
                            : 'Connect your Spotify account to get started.'}
                    </Text>
                    <View style={styles.gap} />
                    {connected ? (
                        <View style={styles.btnRow}>
                            <Button
                                label="Disconnect"
                                onPress={logout}
                                kind="secondary"
                                style={styles.btnHalf}
                            />
                            <Button
                                label="Reconnect"
                                onPress={() => promptAsync()}
                                style={styles.btnHalf}
                            />
                        </View>
                    ) : (
                        <Button label="Connect Spotify" onPress={() => promptAsync()} />
                    )}
                </View>

                <View style={[styles.card, styles.cardSpacing]}>
                    <Text style={styles.cardTitle}>Saved Sessions</Text>
                    <Text style={styles.caption}>
                        {sessionCount === 0
                            ? 'No ranking sessions saved on this device.'
                            : `${sessionCount} ${sessionCount === 1 ? 'session' : 'sessions'} saved locally on this device.`}
                    </Text>
                    {sessionCount > 0 && (
                        <>
                            <View style={styles.gap} />
                            <Button
                                label="Clear Saved Sessions"
                                onPress={handleClearSessions}
                                kind="secondary"
                            />
                        </>
                    )}
                </View>
            </View>
        </Screen>
    );
}

const styles = StyleSheet.create({
    header: {
        paddingTop: theme.spacing(8),
        paddingHorizontal: theme.spacing(5),
        paddingBottom: theme.spacing(4),
    },
    title: { ...theme.typography.title },
    body: {
        flex: 1,
        paddingHorizontal: theme.spacing(5),
    },
    card: {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        padding: theme.spacing(5),
    },
    cardSpacing: {
        marginTop: theme.spacing(4),
    },
    cardTitle: {
        ...theme.typography.subtitle,
        marginBottom: theme.spacing(2),
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing(3),
        gap: theme.spacing(3),
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
    },
    profileTexts: {
        flex: 1,
    },
    dot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    dotOn: { backgroundColor: theme.colors.accent },
    dotOff: { backgroundColor: theme.colors.textMuted },
    statusText: {
        ...theme.typography.subtitle,
        fontSize: 15,
    },
    emailText: {
        color: theme.colors.textMuted,
        fontSize: 12,
        marginTop: 2,
    },
    caption: {
        color: theme.colors.textSecondary,
        fontSize: 14,
        lineHeight: 20,
    },
    gap: { height: theme.spacing(4) },
    btnRow: {
        flexDirection: 'row',
        gap: theme.spacing(3),
    },
    btnHalf: { flex: 1 },
});
