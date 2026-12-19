import React from 'react';
import { View, Text, StyleSheet, Image, Pressable, ViewStyle, Alert, Platform, useWindowDimensions } from 'react-native';
import { theme } from '../../theme';

interface ListItemProps {
    title: string;
    subtitle?: string;
    imageUrl?: string;
    placeholderIcon?: string;
    onPress?: () => void;
    trailing?: React.ReactNode;
    style?: ViewStyle;
    onPlayPress?: () => void;
    canPlay?: boolean;
    isPlaying?: boolean;
}

export function ListItem({
    title,
    subtitle,
    imageUrl,
    placeholderIcon = '*',
    onPress,
    trailing,
    style,
    onPlayPress,
    canPlay,
    isPlaying = false,
}: ListItemProps) {
    const notify = (msg: string) => {
        if (Platform.OS === 'web' && typeof (globalThis as any).alert === 'function') {
            (globalThis as any).alert(msg);
            return;
        }
        Alert.alert(msg);
    };
    const { width } = useWindowDimensions();
    const artRadius = theme.artworkRadius(width);
    const isPlayable = onPlayPress ? (canPlay !== undefined ? canPlay : true) : false;
    const mainContent = (
        <View style={styles.mainContent}>
            {imageUrl ? (
                <Image source={{ uri: imageUrl }} style={[styles.thumb, { borderRadius: artRadius }]} />
            ) : (
                <View style={[styles.thumbPlaceholder, { borderRadius: artRadius }]}>
                    <Text style={styles.thumbText}>{placeholderIcon}</Text>
                </View>
            )}
            <View style={styles.texts}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
        </View>
    );

    // Keep trailing actions/play button outside the row Pressable so HTML never
    // nests <button>/<a> elements inside another <button> on react-native-web.
    return (
        <View style={[styles.container, style]}>
            {onPress ? (
                <Pressable onPress={onPress} style={({ pressed }) => [styles.mainPressable, pressed && styles.pressed]}>
                    {mainContent}
                </Pressable>
            ) : (
                <View style={styles.mainPressable}>{mainContent}</View>
            )}
            <View style={styles.trailing}>
                {onPlayPress && isPlayable ? (
                    <Pressable
                        onPress={() => {
                            if (isPlayable) {
                                onPlayPress();
                            } else {
                                notify('No preview available');
                            }
                        }}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={isPlaying ? `Stop preview of ${title}` : `Play preview of ${title}`}
                        style={[
                            styles.playBtn,
                            isPlaying && styles.playBtnActive,
                            !isPlayable && styles.playBtnDisabled,
                        ]}
                    >
                        <Text style={[styles.playText, !isPlayable && styles.playTextDisabled]}>
                            {isPlaying ? '■' : '▶'}
                        </Text>
                    </Pressable>
                ) : null}
                {trailing}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: theme.spacing(3),
        paddingHorizontal: theme.spacing(4),
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
    },
    mainPressable: {
        flex: 1,
    },
    mainContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    thumb: {
        width: 50,
        height: 50,
        borderRadius: theme.radius.sm,
        marginRight: theme.spacing(3),
    },
    thumbPlaceholder: {
        width: 50,
        height: 50,
        borderRadius: theme.radius.sm,
        marginRight: theme.spacing(3),
        backgroundColor: theme.colors.surfaceSubtle,
        alignItems: 'center',
        justifyContent: 'center',
    },
    thumbText: {
        color: theme.colors.accent,
        fontWeight: '700',
    },
    texts: {
        flex: 1,
    },
    trailing: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing(2),
    },
    pressed: {
        opacity: 0.8,
    },
    title: {
        color: theme.colors.textPrimary,
        fontSize: 16,
        fontWeight: '700',
    },
    subtitle: {
        color: theme.colors.textSecondary,
        fontSize: 13,
        marginTop: 2,
    },
    playBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: theme.colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing(2),
        zIndex: 2,
    },
    playBtnDisabled: {
        backgroundColor: theme.colors.surfaceSubtle,
    },
    playBtnActive: {
        backgroundColor: '#FFFFFF',
    },
    playText: {
        color: theme.colors.accentText,
        fontWeight: '800',
    },
    playTextDisabled: {
        color: theme.colors.textSecondary,
    },
});
