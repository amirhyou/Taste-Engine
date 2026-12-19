import { Alert, Platform } from 'react-native';

interface ConfirmOptions {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    destructive?: boolean;
}

/**
 * Cross-platform confirmation dialog.
 * react-native-web does not implement multi-button Alert.alert, so web uses window.confirm.
 */
export function confirmAction({
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    destructive = false,
}: ConfirmOptions): Promise<boolean> {
    if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
            return Promise.resolve(window.confirm(`${title}\n\n${message}`));
        }
        return Promise.resolve(false);
    }

    return new Promise((resolve) => {
        Alert.alert(
            title,
            message,
            [
                { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
                {
                    text: confirmText,
                    style: destructive ? 'destructive' : 'default',
                    onPress: () => resolve(true),
                },
            ],
            { cancelable: true, onDismiss: () => resolve(false) }
        );
    });
}
