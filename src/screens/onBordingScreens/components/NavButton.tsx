import React, { memo } from 'react';
import { Pressable, StyleSheet, StyleProp, View, ViewStyle } from 'react-native';
import Colors from '../../../units/Colors';

const BG = Colors.background || '#0E1A2E';
const DISABLED = '#3A4A60';

/**
 * Thin chevron as in the design (icon fonts only come with a thick stroke).
 * CHEVRON_SIZE: arm length of the "V" (the V is ~1.4x this tall).
 * CHEVRON_STROKE: line thickness.
 */
const CHEVRON_SIZE = 12;
const CHEVRON_STROKE = 1.5;

export interface NavButtonProps {
  direction: 'prev' | 'next';
  onPress?: () => void;
  disabled?: boolean;
  variant?: 'outline' | 'filled';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const NavButton: React.FC<NavButtonProps> = ({
  direction,
  onPress,
  disabled = false,
  variant = 'outline',
  accessibilityLabel,
  style,
}) => {
  const isFilled = variant === 'filled';
  const isPrev = direction === 'prev';

  const chevronColor = disabled ? '#4B5B72' : isFilled ? BG : '#FFFFFF';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        isFilled ? styles.btnFilled : styles.btnOutline,
        disabled && styles.btnDisabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {/* Two borders of a small square, turned 45°, make a thin chevron. The
          shift keeps the visible "V" (not the square) in the exact centre. */}
      <View
        style={[
          styles.chevron,
          {
            borderColor: chevronColor,
            transform: [
              { translateX: isPrev ? CHEVRON_SIZE * 0.25 : -CHEVRON_SIZE * 0.25 },
              { rotate: isPrev ? '-135deg' : '45deg' },
            ],
          },
        ]}
      />
    </Pressable>
  );
};

export default memo(NavButton);

const styles = StyleSheet.create({
  btn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFilled: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  btnOutline: {
    borderWidth: 1.2,
    borderColor: DISABLED,
    backgroundColor: 'transparent',
  },
  btnDisabled: {
    borderColor: '#3A4A60',
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.75,
  },
  chevron: {
    width: CHEVRON_SIZE,
    height: CHEVRON_SIZE,
    borderTopWidth: CHEVRON_STROKE,
    borderRightWidth: CHEVRON_STROKE,
  },
});
