import { Platform } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

type PlayingListener = (url: string | null) => void;

/**
 * Cross-platform singleton audio preview player.
 * - Web: HTMLAudioElement (with onended/onerror cleanup)
 * - Native (iOS/Android): expo-audio AudioPlayer
 */
class AudioPreview {
    private currentUrl: string | null = null;
    private listeners = new Set<PlayingListener>();
    private playSeq = 0;

    // Web
    private webAudio: HTMLAudioElement | null = null;

    // Native
    private nativePlayer: AudioPlayer | null = null;
    private nativeStatusSub: { remove?: () => void } | null = null;

    private notify(url: string | null) {
        this.currentUrl = url;
        this.listeners.forEach((listener) => listener(url));
    }

    subscribe(listener: PlayingListener): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    getPlayingUrl(): string | null {
        return this.currentUrl;
    }

    async play(url: string): Promise<void> {
        const seq = ++this.playSeq;
        if (Platform.OS === 'web') {
            try {
                await this.stopInternal();
                if (seq !== this.playSeq) return;
                const audio = new Audio(url);
                audio.onended = () => {
                    if (this.webAudio === audio) {
                        this.webAudio = null;
                        this.notify(null);
                    }
                };
                audio.onerror = () => {
                    if (this.webAudio === audio) {
                        this.webAudio = null;
                        this.notify(null);
                    }
                };
                this.webAudio = audio;
                this.notify(url);
                await audio.play();
                if (seq !== this.playSeq) {
                    audio.onended = null;
                    audio.onerror = null;
                    try { audio.pause(); } catch {}
                    if (this.webAudio === audio) {
                        this.webAudio = null;
                    }
                }
            } catch (err) {
                if (seq === this.playSeq) {
                    this.webAudio = null;
                    this.notify(null);
                    throw err instanceof Error ? err : new Error('Web audio playback failed');
                }
            }
            return;
        }

        await this.stopInternal();
        if (seq !== this.playSeq) return;
        const player = createAudioPlayer({ uri: url });
        if (seq !== this.playSeq) {
            try { player.remove(); } catch {}
            return;
        }
        this.nativePlayer = player;
        this.nativeStatusSub = player.addListener('playbackStatusUpdate', (status) => {
            if (status.didJustFinish) {
                void this.stop();
            }
        });
        this.notify(url);
        player.play();
    }

    async stop(): Promise<void> {
        this.playSeq += 1;
        await this.stopInternal();
    }

    private async stopInternal(): Promise<void> {
        if (Platform.OS === 'web') {
            if (this.webAudio) {
                const audio = this.webAudio;
                audio.onended = null;
                audio.onerror = null;
                try { audio.pause(); } catch {}
                this.webAudio = null;
            }
            if (this.currentUrl !== null) {
                this.notify(null);
            }
            return;
        }

        if (this.nativeStatusSub?.remove) {
            try { this.nativeStatusSub.remove(); } catch {}
        }
        this.nativeStatusSub = null;

        const player = this.nativePlayer;
        this.nativePlayer = null;
        if (player) {
            try { player.pause(); } catch {}
            try { player.remove(); } catch {}
        }
        if (this.currentUrl !== null) {
            this.notify(null);
        }
    }
}

export const audioPreview = new AudioPreview();
