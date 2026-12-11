import { useMemo, useRef } from 'react';
import { Animated, PanResponder } from 'react-native';

/**
 * Lets a bottom sheet be dragged down and closed. Spread `panHandlers` on the sheet and put
 * `translateY` in its transform. A downward drag past `distance` (or a quick flick) closes it;
 * a shorter one springs back. Taps and sideways moves are left to the sheet's own buttons.
 */
export const useSwipeDownToClose = (onClose: () => void, distance = 100) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onMoveShouldSetPanResponderCapture: (_e, g) =>
          g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderMove: (_e, g) => {
          translateY.setValue(Math.max(0, g.dy));
        },
        onPanResponderRelease: (_e, g) => {
          if (g.dy > distance || g.vy > 0.8) {
            Animated.timing(translateY, {
              toValue: 600,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              onCloseRef.current();
              translateY.setValue(0);
            });
          } else {
            Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [distance, translateY],
  );

  return { translateY, panHandlers: panResponder.panHandlers };
};

export default useSwipeDownToClose;
