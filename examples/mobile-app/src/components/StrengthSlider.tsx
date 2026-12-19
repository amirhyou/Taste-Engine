import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { theme } from '../theme';

interface StrengthSliderProps {
    onVote: (strength: number) => void;
    onValueChange?: (value: number) => void;
    disabled?: boolean;
    allowTie?: boolean;
    leftLabel?: string;
    rightLabel?: string;
}

// @react-native-community/slider's web component uses `initialValue || minimumValue`,
// which treats `0` as falsy and pins the thumb to the far left when the range is -1..1.
// Shift the underlying slider range to 0..2 so the center value (1) is always truthy.
const SLIDER_CENTER = 1;

export const StrengthSlider: React.FC<StrengthSliderProps> = ({
    onVote,
    onValueChange,
    disabled,
    allowTie = true,
    leftLabel = 'Prefer Left',
    rightLabel = 'Prefer Right',
}) => {
    const [value, setValue] = React.useState(0);

    const handleValueChange = (rawVal: number) => {
        const val = rawVal - SLIDER_CENTER;
        // Multi-stage haptics:
        // 1. Center crossing (Medium)
        if ((value < 0 && val >= 0) || (value > 0 && val <= 0)) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        }
        // 2. Threshold markers at +/- 0.5 (Light)
        else if (
            (value < 0.5 && val >= 0.5) || (value > 0.5 && val <= 0.5) ||
            (value < -0.5 && val >= -0.5) || (value > -0.5 && val <= -0.5)
        ) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
        setValue(val);
        onValueChange?.(val);
    };

    const handleSlidingComplete = (rawVal: number) => {
        const val = rawVal - SLIDER_CENTER;
        onVote(val);
        setValue(0); // Reset for next pair
        onValueChange?.(0);
    };

    const absVal = Math.abs(value);
    const isTieBand = absVal < 0.1;
    const statusLabel = isTieBand
        ? (allowTie ? 'Release to Tie' : 'Slide left or right to pick')
        : absVal >= 0.65
            ? (value < 0 ? `Strongly ${leftLabel}` : `Strongly ${rightLabel}`)
            : (value < 0 ? leftLabel : rightLabel);

    return (
        <View style={styles.container}>
            <Text style={[styles.statusLabel, !isTieBand && styles.statusLabelActive]}>
                {statusLabel}
            </Text>
            {/* @ts-ignore: Slider typing mismatch in some environments */}
            <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={2}
                lowerLimit={0}
                upperLimit={2}
                value={value + SLIDER_CENTER}
                onValueChange={handleValueChange}
                onSlidingComplete={handleSlidingComplete}
                minimumTrackTintColor={theme.colors.accent}
                maximumTrackTintColor={theme.colors.accent}
                thumbTintColor="#FFFFFF"
                disabled={disabled}
                accessibilityLabel="Preference strength slider"
                accessibilityHint={
                    allowTie
                        ? 'Slide left for the first track, right for the second track, or release near center to tie.'
                        : 'Slide left for the first track or right for the second track.'
                }
            />
            <View style={styles.labelsRow}>
                <Text style={[styles.endLabel, value <= -0.1 && styles.endLabelActive]}>{leftLabel}</Text>
                <Text style={[styles.centerLabel, isTieBand && allowTie && styles.endLabelActive]}>
                    {allowTie ? 'Tie' : '•'}
                </Text>
                <Text style={[styles.endLabel, value >= 0.1 && styles.endLabelActive]}>{rightLabel}</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        width: '100%',
        paddingHorizontal: 20,
        marginVertical: 12,
    },
    statusLabel: {
        color: theme.colors.textSecondary,
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 6,
    },
    statusLabelActive: {
        color: theme.colors.accent,
    },
    slider: {
        width: '100%',
        height: 40,
    },
    labelsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 2,
    },
    endLabel: {
        color: theme.colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
    },
    centerLabel: {
        color: theme.colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
    },
    endLabelActive: {
        color: theme.colors.textPrimary,
    },
});
