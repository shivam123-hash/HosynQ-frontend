import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleProp,
  ViewStyle,
} from 'react-native';

interface FadeInViewProps {
  /** Position in the screen, top to bottom: each step starts a little later. */
  index?: number;
  /**
   * Fixed for the life of the view: false renders the children as they are.
   * (Used so data from cache, tab switches and tests show without animation.)
   */
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const DURATION_MS = 380;
const STAGGER_MS = 70;
const MAX_STAGGER_STEPS = 8;
const SLIDE_FROM_PX = -14;

/**
 * Fades a section in while sliding it down into place, one section after
 * another from the top of the screen. Plays once, when the view mounts.
 */
const FadeInView: React.FC<FadeInViewProps> = ({
  index = 0,
  enabled = true,
  style,
  children,
}) => {
  const enabledRef = useRef(enabled);
  const progress = useRef(
    new Animated.Value(enabledRef.current ? 0 : 1),
  ).current;

  useEffect(() => {
    if (!enabledRef.current) return;
    let cancelled = false;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_MS,
      delay: Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    // Respect the phone's "Reduce motion" setting: show at once.
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduceMotion => {
        if (cancelled) return;
        if (reduceMotion) progress.setValue(1);
        else animation.start();
      })
      .catch(() => {
        if (!cancelled) animation.start();
      });
    return () => {
      cancelled = true;
      animation.stop();
    };
    // Plays once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!enabledRef.current) {
    return <>{children}</>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [SLIDE_FROM_PX, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

/**
 * True right after a loader/skeleton gives way to content (within `windowMs`),
 * so only that first reveal animates. Content that is already there — tab
 * switches, cached data, pull-to-refresh, sub-tab changes later on — shows
 * without animation.
 */
export const useEntranceAfterLoading = (
  showingLoader: boolean,
  windowMs = 1500,
): boolean => {
  const sawLoaderRef = useRef(false);
  const revealedAtRef = useRef<number | null>(null);
  if (showingLoader) {
    sawLoaderRef.current = true;
    revealedAtRef.current = null;
  } else if (sawLoaderRef.current && revealedAtRef.current === null) {
    revealedAtRef.current = Date.now();
  }
  return (
    revealedAtRef.current !== null &&
    Date.now() - revealedAtRef.current < windowMs
  );
};

export default FadeInView;
