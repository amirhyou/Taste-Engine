import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useSpotifyAuth } from '../services/spotifyAuth';
import { PairStack } from '../components/PairStack';
import { StrengthSlider } from '../components/StrengthSlider';
import { engineManager } from '../services/engineManager';
import { sessionController } from '../services/sessionController';
import { sessionManager } from '../services/sessionManager';
import { audioPreview } from '../services/audioPreview';
import { Screen } from '../components/ui/Screen';
import { Button } from '../components/ui/Button';
import { SpotifyAttribution } from '../components/ui/SpotifyAttribution';
import { theme } from '../theme';

import ResultScreen from './ResultScreen';
import { AppShell } from '../layout/AppShell';

const sessionsListListeners = new Set<() => void>();

/** Signals VotingScreen to return to the main playlists list (e.g., on Sessions tab press). */
export function requestSessionsList() {
    sessionsListListeners.forEach((fn) => fn());
}

export default function VotingScreen() {
    const { token, initialized, promptAsync, ready } = useSpotifyAuth();
    const [view, setView] = React.useState<'picker' | 'voter' | 'results'>('picker');
    const [pair, setPair] = React.useState<any>(null);
    const [stability, setStability] = React.useState(0);
    const [targetQ, setTargetQ] = React.useState(90);
    const [targetK, setTargetK] = React.useState(0);
    const [voteCount, setVoteCount] = React.useState(0);
    const [canUndo, setCanUndo] = React.useState(false);
    const [canStop, setCanStop] = React.useState(false);
    const [cycleCount, setCycleCount] = React.useState(0);
    const [playlistName, setPlaylistName] = React.useState<string>('');
    const [message, setMessage] = React.useState('Loading...');
    const [sliderValue, setSliderValue] = React.useState(0);
    const voteInFlight = React.useRef(false);
    const [isOffline, setIsOffline] = React.useState(false);

    const syncSessionState = React.useCallback(() => {
        setPair(sessionController.getActivePair());
        setStability(sessionController.getStability());
        setTargetQ(sessionController.getTargetQ());
        setTargetK(sessionController.getTargetK());
        setVoteCount(sessionController.getVoteCount());
        setCanUndo(sessionController.canUndo());
        setCanStop(sessionController.canExport());
        setCycleCount(sessionController.getCycleCount());
        setMessage(sessionController.getStatusMessage());
        const pid = engineManager.getCurrentPlaylistId();
        setPlaylistName(pid ? (sessionManager.getSession(pid)?.playlistName ?? '') : '');
        setSliderValue(0);
    }, []);

    React.useEffect(() => {
        const listener = () => {
            void audioPreview.stop();
            setView('picker');
        };
        sessionsListListeners.add(listener);
        return () => {
            sessionsListListeners.delete(listener);
        };
    }, []);

    React.useEffect(() => {
        const unsub = NetInfo.addEventListener(state => {
            setIsOffline(state.isConnected === false || state.isInternetReachable === false);
        });
        return () => unsub();
    }, []);

    React.useEffect(() => {
        if (token) {
            try {
                engineManager.getEngine();
                sessionController.init();
                syncSessionState();
                setView('voter');
            } catch {
                setView('picker');
            }
        }
    }, [token, syncSessionState]);

    React.useEffect(() => {
        if (view !== 'voter') {
            void audioPreview.stop();
        }
    }, [view]);

    const handlePlaylistSelected = () => {
        sessionController.init();
        syncSessionState();
        setView('voter');
    };

    const handleVote = async (strength: number) => {
        if (!pair || voteInFlight.current) return;
        voteInFlight.current = true;
        void audioPreview.stop();
        try {
            await sessionController.ingest(strength);
            const next = sessionController.getActivePair();
            if (!next) {
                setView('results');
            } else {
                syncSessionState();
            }
        } finally {
            voteInFlight.current = false;
        }
    };

    const handleSkip = async () => {
        if (!pair || voteInFlight.current) return;
        voteInFlight.current = true;
        void audioPreview.stop();
        try {
            await sessionController.skip();
            const next = sessionController.getActivePair();
            if (!next) {
                setView('results');
            } else {
                syncSessionState();
            }
        } finally {
            voteInFlight.current = false;
        }
    };

    const handleUndo = async () => {
        if (!sessionController.canUndo() || voteInFlight.current) return;
        voteInFlight.current = true;
        void audioPreview.stop();
        try {
            const restored = await sessionController.undo();
            if (restored) {
                syncSessionState();
            }
        } finally {
            voteInFlight.current = false;
        }
    };

    if (!initialized) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={theme.colors.accent} />
                </View>
            </Screen>
        );
    }

    if (!token) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <Text style={styles.connectTitle}>Tastify</Text>
                    <Text style={styles.connectSubtitle}>Rank your music with AI-powered pairwise voting</Text>
                    <Button label="Connect Spotify" onPress={() => promptAsync()} disabled={!ready} style={styles.connectBtn} />
                </View>
            </Screen>
        );
    }

    if (view === 'picker') {
        return <AppShell onSelected={handlePlaylistSelected} />;
    }

    if (view === 'results') {
        return <ResultScreen onRestart={() => setView('picker')} />;
    }

    const highlightedSide: 'a' | 'b' | null =
        sliderValue <= -0.1 ? 'a' : sliderValue >= 0.1 ? 'b' : null;
    const progressPct = Math.min(100, Math.max(0, stability));

    return (
        <Screen>
            <View style={styles.header}>
                <View style={styles.navBar}>
                    <Button
                        label="← Back"
                        onPress={() => setView('picker')}
                        kind="secondary"
                        style={styles.backBtn}
                    />
                    {playlistName ? (
                        <Text style={styles.playlistMeta} numberOfLines={1}>
                            {playlistName}{targetK > 0 ? ` · Top ${targetK}` : ''} · {voteCount} votes
                        </Text>
                    ) : (
                        <Text style={styles.playlistMeta}>
                            {targetK > 0 ? `Top ${targetK} · ` : ''}{voteCount} votes
                        </Text>
                    )}
                </View>
                <Text style={styles.label}>{message}</Text>
                <View style={styles.progressRow}>
                    <View style={styles.progressTrack}>
                        <View
                            style={[
                                styles.progressFill,
                                { width: `${progressPct}%` },
                                canStop && styles.progressFillReady,
                            ]}
                        />
                    </View>
                    <Text style={styles.stability}>
                        {stability}% / {targetQ}%
                    </Text>
                </View>
            </View>

            {isOffline && (
                <View style={styles.offlineBanner}>
                    <Text style={styles.offlineText}>Offline — progress is saved on device</Text>
                </View>
            )}

            {cycleCount > 0 && (
                <View style={styles.cycleBanner}>
                    <Text style={styles.cycleText}>
                        Resolving {cycleCount} preference {cycleCount === 1 ? 'cycle' : 'cycles'} — comparing close tracks
                    </Text>
                </View>
            )}

            {pair ? (
                <>
                    <PairStack
                        itemA={sessionController.getMetadata(pair.a)}
                        itemB={sessionController.getMetadata(pair.b)}
                        highlightedSide={highlightedSide}
                        onSelectA={() => handleVote(-0.7)}
                        onSelectB={() => handleVote(0.7)}
                    />
                    <StrengthSlider
                        onVote={handleVote}
                        onValueChange={setSliderValue}
                        allowTie={true}
                    />
                    <View style={styles.quickActions}>
                        <Button
                            label="Undo"
                            onPress={handleUndo}
                            kind="secondary"
                            style={[styles.quickBtn, !canUndo && styles.disabledBtn]}
                        />
                        <Button
                            label="Skip Pair"
                            onPress={handleSkip}
                            kind="secondary"
                            style={styles.quickBtn}
                        />
                    </View>
                    <View style={styles.footer}>
                        <Button
                            label={canStop ? 'View Final Results ✓' : 'View Results'}
                            onPress={() => setView('results')}
                            style={styles.footerBtn}
                        />
                    </View>
                    <SpotifyAttribution compact style={styles.attribution} />
                </>
            ) : (
                <View style={styles.centered}>
                    <Text style={styles.label}>All pairs compared!</Text>
                    <View style={{ height: theme.spacing(4) }} />
                    <Button label="View Results" onPress={() => setView('results')} />
                </View>
            )}
        </Screen>
    );
}

const styles = StyleSheet.create({
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: theme.spacing(8),
    },
    connectTitle: {
        ...theme.typography.title,
        fontSize: 32,
        marginBottom: theme.spacing(3),
    },
    connectSubtitle: {
        color: theme.colors.textSecondary,
        fontSize: 15,
        textAlign: 'center',
        marginBottom: theme.spacing(8),
        lineHeight: 22,
    },
    connectBtn: {
        width: '100%',
    },
    header: {
        paddingTop: theme.spacing(3),
        paddingHorizontal: theme.spacing(5),
        alignItems: 'center',
        paddingBottom: theme.spacing(2),
    },
    navBar: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: theme.spacing(2),
        gap: theme.spacing(3),
    },
    backBtn: {
        paddingHorizontal: theme.spacing(3),
        paddingVertical: theme.spacing(1.5),
    },
    playlistMeta: {
        flex: 1,
        color: theme.colors.textSecondary,
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'right',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    label: {
        color: theme.colors.textPrimary,
        fontSize: 19,
        fontWeight: '600',
        textAlign: 'center',
    },
    progressRow: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        marginTop: theme.spacing(2),
        gap: theme.spacing(3),
    },
    progressTrack: {
        flex: 1,
        height: 6,
        backgroundColor: theme.colors.surfaceSubtle,
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        backgroundColor: theme.colors.accent,
        borderRadius: 3,
    },
    progressFillReady: {
        backgroundColor: '#22c55e',
    },
    stability: {
        color: theme.colors.accent,
        fontSize: 12,
        fontWeight: '700',
        minWidth: 68,
        textAlign: 'right',
    },
    quickActions: {
        flexDirection: 'row',
        paddingHorizontal: theme.spacing(5),
        marginBottom: theme.spacing(2),
        gap: theme.spacing(3),
    },
    quickBtn: {
        flex: 1,
        paddingVertical: theme.spacing(2),
    },
    disabledBtn: {
        opacity: 0.4,
    },
    footer: {
        flexDirection: 'row',
        paddingHorizontal: theme.spacing(5),
        paddingBottom: theme.spacing(2),
        gap: theme.spacing(3),
    },
    footerBtn: {
        flex: 1,
    },
    attribution: {
        paddingBottom: theme.spacing(3),
    },
    offlineBanner: {
        backgroundColor: '#FFF3CD',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 6,
        marginBottom: 8,
        marginHorizontal: 20,
        alignItems: 'center',
    },
    offlineText: {
        color: '#856404',
        fontSize: 12,
    },
    cycleBanner: {
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderColor: 'rgba(245, 158, 11, 0.35)',
        borderWidth: 1,
        paddingVertical: 5,
        paddingHorizontal: 12,
        borderRadius: 6,
        marginBottom: 4,
        marginHorizontal: 20,
        alignItems: 'center',
    },
    cycleText: {
        color: '#fcd34d',
        fontSize: 12,
        fontWeight: '500',
    },
});
