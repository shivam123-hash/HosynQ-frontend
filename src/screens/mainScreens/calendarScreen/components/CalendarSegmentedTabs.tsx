import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  LayoutChangeEvent,
} from 'react-native';
import { CalendarViewMode } from '../types';

export interface CalendarSegmentedTabsProps {
  activeTab: CalendarViewMode;
  onTabChange: (tab: CalendarViewMode) => void;
}

const TABS: { id: CalendarViewMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

export const CalendarSegmentedTabs: React.FC<CalendarSegmentedTabsProps> = ({
  activeTab,
  onTabChange,
}) => {
  const [trackWidth, setTrackWidth] = useState<number>(0);
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => t.id === activeTab),
  );
  const animValue = useRef(new Animated.Value(activeIndex)).current;

  useEffect(() => {
    Animated.spring(animValue, {
      toValue: activeIndex,
      useNativeDriver: true,
      tension: 68,
      friction: 10,
    }).start();
  }, [activeIndex, animValue]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && width !== trackWidth) {
      setTrackWidth(width);
    }
  };

  // Track padding is 4 on left and 4 on right = 8
  const pillWidth = trackWidth > 8 ? (trackWidth - 8) / TABS.length : 0;

  const translateX = animValue.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [0, pillWidth, pillWidth * 2],
  });

  return (
    <View style={styles.container}>
      <View style={styles.tabsTrack} onLayout={handleTrackLayout}>
        {/* Animated Sliding Pill */}
        {pillWidth > 0 && (
          <Animated.View
            style={[
              styles.animatedSlider,
              {
                width: pillWidth,
                transform: [{ translateX }],
              },
            ]}
          />
        )}

        {TABS.map((tab, idx) => {
          const isActive = activeTab === tab.id;
          const activeOpacity = animValue.interpolate({
            inputRange: [0, 1, 2],
            outputRange: [
              idx === 0 ? 1 : 0,
              idx === 1 ? 1 : 0,
              idx === 2 ? 1 : 0,
            ],
          });
          const inactiveOpacity = animValue.interpolate({
            inputRange: [0, 1, 2],
            outputRange: [
              idx === 0 ? 0 : 1,
              idx === 1 ? 0 : 1,
              idx === 2 ? 0 : 1,
            ],
          });

          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabBtn}
              onPress={() => onTabChange(tab.id)}
              activeOpacity={0.85}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${tab.label} view`}
            >
              <Animated.View
                style={[styles.labelLayer, { opacity: activeOpacity }]}
                pointerEvents="none"
              >
                <Text style={[styles.tabText, styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </Animated.View>
              <Animated.View
                style={[
                  styles.labelLayer,
                  styles.absoluteLayer,
                  { opacity: inactiveOpacity },
                ]}
                pointerEvents="none"
              >
                <Text style={styles.tabText}>{tab.label}</Text>
              </Animated.View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default CalendarSegmentedTabs;

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  tabsTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    backgroundColor: 'transparent',
    borderRadius: 24,
    padding: 4,
    borderWidth: 1.5,
    borderColor: '#3A4556',
    position: 'relative',
  },
  animatedSlider: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    backgroundColor: '#F0913A',
    borderRadius: 20,
    shadowColor: '#F0913A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 4,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  labelLayer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  absoluteLayer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#CAD4DF',
  },
  tabTextActive: {
    color: '#0B1A2F',
    fontFamily: 'Roboto-Bold',
  },
});
