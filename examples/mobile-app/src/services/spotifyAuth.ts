import * as React from 'react';
import { Platform, Alert } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri, useAuthRequest, ResponseType } from 'expo-auth-session';
import Constants from 'expo-constants';
import { AuthStorage } from './storage';
import { SPOTIFY_CLIENT_ID, SPOTIFY_DISCOVERY } from './spotifyConfig';

WebBrowser.maybeCompleteAuthSession();

const SCOPES = [
    'user-read-private',
    'user-read-email',
    'playlist-read-private',
    'playlist-read-collaborative',
    'playlist-modify-public',
    'playlist-modify-private',
];

interface AuthState {
    token: string | null;
    initialized: boolean;
}

let authState: AuthState = { token: null, initialized: false };
let initPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setAuthState(next: AuthState) {
    authState = next;
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function getSnapshot(): AuthState {
    return authState;
}

function ensureAuthInitialized(): Promise<void> {
    if (!initPromise) {
        initPromise = AuthStorage.getToken('spotify_access_token')
            .then((t) => {
                // Only apply initial load if auth state wasn't already updated (e.g. by login/logout).
                if (!authState.initialized) {
                    setAuthState({ token: t ?? null, initialized: true });
                }
            })
            .catch(() => {
                if (!authState.initialized) {
                    setAuthState({ token: null, initialized: true });
                }
            });
    }
    return initPromise;
}

export function useSpotifyAuth() {
    const { token, initialized } = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    const isExpoGo = Constants.appOwnership === 'expo';
    const useProxy = Platform.OS !== 'web' && isExpoGo;
    const redirectUri = Platform.OS === 'web'
        ? (process.env.EXPO_PUBLIC_WEB_REDIRECT_URI ?? 'http://127.0.0.1:8081')
        : (useProxy
            ? makeRedirectUri()
            : makeRedirectUri({ scheme: 'taste-engine', path: 'oauth' }));

    const [request, response, promptAsync] = useAuthRequest(
        {
            responseType: ResponseType.Code,
            clientId: SPOTIFY_CLIENT_ID,
            scopes: SCOPES,
            usePKCE: true,
            redirectUri,
            extraParams: {
                // Force consent dialog so playlist scopes are explicitly granted when re-connecting.
                show_dialog: 'true',
            },
        },
        SPOTIFY_DISCOVERY
    );

    const exchangedCodeRef = React.useRef<string | null>(null);

    React.useEffect(() => {
        if (response?.type !== 'success') return;
        const code = response.params.code;
        if (!code) return;
        const verifier = request?.codeVerifier;
        if (!verifier) {
            // useAuthRequest may not have populated PKCE yet; retry when `request` updates.
            return;
        }
        if (exchangedCodeRef.current === code) return;
        exchangedCodeRef.current = code;

        void (async () => {
            try {
                const tokenResponse = await fetch(SPOTIFY_DISCOVERY.tokenEndpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                    },
                    body: new URLSearchParams({
                        grant_type: 'authorization_code',
                        code,
                        redirect_uri: redirectUri,
                        client_id: SPOTIFY_CLIENT_ID,
                        code_verifier: verifier,
                    }).toString(),
                });

                const data = await tokenResponse.json();
                if (data.access_token) {
                    await AuthStorage.saveToken('spotify_access_token', data.access_token);
                    if (data.refresh_token) {
                        await AuthStorage.saveToken('spotify_refresh_token', data.refresh_token);
                    }
                    setAuthState({ token: data.access_token, initialized: true });
                    return;
                }
                const msg =
                    typeof data.error_description === 'string'
                        ? data.error_description
                        : typeof data.error === 'string'
                            ? data.error
                            : !tokenResponse.ok
                                ? `HTTP ${tokenResponse.status}`
                                : 'Token exchange failed';
                Alert.alert('Spotify sign-in failed', msg);
            } catch (error) {
                console.error('Error exchanging token:', error);
                Alert.alert(
                    'Spotify sign-in failed',
                    error instanceof Error ? error.message : 'Unknown error',
                );
            }
        })();
    }, [response, request, redirectUri]);

    React.useEffect(() => {
        void ensureAuthInitialized();
    }, []);

    const logout = async () => {
        await AuthStorage.deleteToken('spotify_access_token');
        await AuthStorage.deleteToken('spotify_refresh_token');
        setAuthState({ token: null, initialized: true });
    };

    return {
        token,
        initialized,
        promptAsync: () => promptAsync(),
        logout,
        ready: !!request,
    };
}
