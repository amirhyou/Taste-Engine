import React from 'react';
import { View, Text, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSpotifyAuth } from '@/src/services/spotifyAuth';
import { useSpotifyUser } from '@/src/hooks/useSpotifyUser';
import { sessionManager } from '@/src/services/sessionManager';
import { engineManager } from '@/src/services/engineManager';
import { confirmAction } from '@/src/utils/confirm';
import { Button } from '@/src/components/ui/Button';
import { Screen } from '@/src/components/ui/Screen';
import { theme } from '@/src/theme';

export default function SpotifyTab() {
    const { token, initialized, promptAsync, logout, ready } = useSpotifyAuth();
    const { profile } = useSpotifyUser();
    const connected = !!token;
    const [sessionCount, setSessionCount] = React.useState(0);

    const refreshSessions = React.useCallback(() => {
        setSessionCount(sessionManager.getAllSessions().length);
    }, []);

    useFocusEffect(React.useCallback(() => {
        refreshSessions();
    }, [refreshSessions]));

    const handleClearSessions = async () => {
        if (sessionCount === 0) return;
        const confirmed = await confirmAction({
            title: 'Clear saved sessions',
            message: `This will delete all ${sessionCount} saved ranking ${sessionCount === 1 ? 'session' : 'sessions'} stored on this device. Your Spotify playlists will not be affected.`,
            confirmText: 'Clear All',
            cancelText: 'Cancel',
            destructive: true,
        });
        if (!confirmed) return;
        const all = sessionManager.getAllSessions();
        all.forEach(s => sessionManager.deleteSession(s.playlistId));
        await engineManager.clearSession();
        refreshSessions();
    };

    return (
        <Screen>
            <View style={styles.header}>
                <Text style={styles.title}>Spotify</Text>
            </View>
            <View style={styles.body}>
                <View style={styles.card}>
                    {!initialized ? (
                        <View style={styles.statusRow}>
                            <ActivityIndicator size="small" color={theme.colors.accent} />
                            <Text style={styles.statusText}>Checking connection...</Text>
                        </View>
                    ) : (
                        <>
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
                                        disabled={!ready}
                                        style={styles.btnHalf}
                                    />
                                </View>
                            ) : (
                                <Button label="Connect Spotify" onPress={() => promptAsync()} disabled={!ready} />
                            )}
                        </>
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
