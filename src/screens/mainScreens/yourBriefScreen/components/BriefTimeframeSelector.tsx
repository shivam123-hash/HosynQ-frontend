import React, { memo, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  LayoutChangeEvent,
} from 'react-native';
import Colors from '../../../../units/Colors';
import { BriefTimeframe } from '../types';

export interface BriefTimeframeSelectorProps {
  selectedTimeframe: BriefTimeframe;
  onSelectTimeframe: (timeframe: BriefTimeframe) => void;
}

const TIMEFRAMES: { key: BriefTimeframe; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
];

const TRACK_PADDING = 4;
const GAP = 4;

/**
 * Today / Week / Month, with the same feel as the Tasks tabs: the orange pill
 * slides to the chosen tab (spring, native driver) and the labels cross-fade
 * between their light and dark colours.
 */
const BriefTimeframeSelector: React.FC<BriefTimeframeSelectorProps> = ({
  selectedTimeframe,
  onSelectTimeframe,
}) => {
  const selectedIndex = Math.max(
    0,
    TIMEFRAMES.findIndex((t) => t.key === selectedTimeframe),
  );
  const [trackWidth, setTrackWidth] = useState(0);
  const animValue = useRef(new Animated.Value(selectedIndex)).current;

  useEffect(() => {
    Animated.spring(animValue, {
      toValue: selectedIndex,
      useNativeDriver: true,
      tension: 68,
      friction: 10,
    }).start();
  }, [selectedIndex, animValue]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && width !== trackWidth) setTrackWidth(width);
  };

  const inner = trackWidth - TRACK_PADDING * 2 - GAP * (TIMEFRAMES.length - 1);
  const pillWidth = inner > 0 ? inner / TIMEFRAMES.length : 0;

  const translateX = animValue.interpolate({
    inputRange: TIMEFRAMES.map((_, i) => i),
    outputRange: TIMEFRAMES.map((_, i) => i * (pillWidth + GAP)),
  });

  return (
    <View style={styles.container}>
      <View style={styles.segmentedControl} onLayout={handleTrackLayout}>
        {/* Sliding orange pill */}
        {pillWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.slider, { width: pillWidth, transform: [{ translateX }] }]}
          />
        )}

        {TIMEFRAMES.map(({ key, label }, index) => {
          const isActive = selectedTimeframe === key;
          const activeOpacity = animValue.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          });
          const inactiveOpacity = animValue.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [1, 0, 1],
            extrapolate: 'clamp',
          });
          return (
            <TouchableOpacity
              key={key}
              onPress={() => onSelectTimeframe(key)}
              activeOpacity={0.85}
              style={styles.segment}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${label} tab`}
            >
              {/* Light label on the dark track */}
              <Animated.View style={[styles.labelLayer, { opacity: inactiveOpacity }]} pointerEvents="none">
                <Text style={[styles.segmentText, styles.inactiveSegmentText]}>{label}</Text>
              </Animated.View>
              {/* Dark label on the orange pill */}
              <Animated.View
                style={[styles.labelLayer, styles.absoluteLayer, { opacity: activeOpacity }]}
                pointerEvents="none"
              >
                <Text style={[styles.segmentText, styles.activeSegmentText]}>{label}</Text>
              </Animated.View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    marginTop: 14,
  },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: '#3A4556',
    padding: TRACK_PADDING,
    gap: GAP,
    height: 53,
    alignItems: 'center',
  },
  slider: {
    position: 'absolute',
    left: TRACK_PADDING,
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    borderRadius: 21,
    backgroundColor: Colors.primary, // #F0913A
  },
  segment: {
    flex: 1,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
  },
  labelLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  absoluteLayer: {
    ...StyleSheet.absoluteFill,
  },
  segmentText: {
    fontFamily: 'Roboto',
    fontSize: 14,
    lineHeight: 18,
  },
  activeSegmentText: {
    color: '#0B1A2F',
    fontFamily: 'Roboto-Bold',
  },
  inactiveSegmentText: {
    color: '#C9D1DC',
    fontFamily: 'Roboto-Regular',
  },
});

export default memo(BriefTimeframeSelector);
