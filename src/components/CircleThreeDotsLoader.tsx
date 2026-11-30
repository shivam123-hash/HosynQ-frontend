import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, StyleProp, ViewStyle } from 'react-native';

export interface CircleThreeDotsLoaderProps {
  /** Diameter of the circular orbit (default: 28) */
  size?: number;
  /** Diameter of the largest dot (default: 5) */
  dotSize?: number;
  /** Color of the dots (default: #F0913A) */
  color?: string;
  /** Rotation duration in ms (default: 900) */
  duration?: number;
  /** Container style */
  style?: StyleProp<ViewStyle>;
}

const CircleThreeDotsLoader: React.FC<CircleThreeDotsLoaderProps> = ({
  size = 28,
  dotSize = 5,
  color = '#F0913A',
  duration = 900,
  style,
}) => {
  const spinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    spinLoop.start();

    return () => {
      spinLoop.stop();
    };
  }, [spinAnim, duration]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const dot1Size = dotSize;
  const dot2Size = Math.max(3, dotSize * 0.82);
  const dot3Size = Math.max(2.5, dotSize * 0.65);

  return (
    <View style={[styles.wrapper, { width: size, height: size }, style]}>
      <Animated.View
        style={[
          styles.orbitContainer,
          {
            width: size,
            height: size,
            transform: [{ rotate: spin }],
          },
        ]}
      >
        {/* Dot 1: Top (0°) */}
        <View
          style={[
            styles.dotTrack,
            { width: size, height: size, transform: [{ rotate: '0deg' }] },
          ]}
        >
          <View
            style={[
              styles.dot,
              {
                width: dot1Size,
                height: dot1Size,
                borderRadius: dot1Size / 2,
                backgroundColor: color,
                opacity: 1,
              },
            ]}
          />
        </View>

        {/* Dot 2: 120° */}
        <View
          style={[
            styles.dotTrack,
            { width: size, height: size, transform: [{ rotate: '120deg' }] },
          ]}
        >
          <View
            style={[
              styles.dot,
              {
                width: dot2Size,
                height: dot2Size,
                borderRadius: dot2Size / 2,
                backgroundColor: color,
                opacity: 0.65,
              },
            ]}
          />
        </View>

        {/* Dot 3: 240° */}
        <View
          style={[
            styles.dotTrack,
            { width: size, height: size, transform: [{ rotate: '240deg' }] },
          ]}
        >
          <View
            style={[
              styles.dot,
              {
                width: dot3Size,
                height: dot3Size,
                borderRadius: dot3Size / 2,
                backgroundColor: color,
                opacity: 0.35,
              },
            ]}
          />
        </View>
      </Animated.View>
    </View>
  );
};

export default React.memo(CircleThreeDotsLoader);

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotTrack: {
    position: 'absolute',
    top: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  dot: {
    marginTop: 0,
  },
});
