import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Runs an action only after a React Native <Modal> has fully closed.
 *
 * On iOS, opening the camera/gallery (or any native screen) while a Modal is still
 * animating away presents it on top of that closing Modal; when the Modal finishes
 * closing, iOS closes the picker with it and can leave an invisible layer that blocks
 * every touch. Close the sheet, then start the picker from here.
 *
 * Usage:
 *   const { runAfterDismiss, onDismiss } = useAfterModalDismiss();
 *   <Modal visible={open} onDismiss={onDismiss} ... />
 *   onPress={() => { setOpen(false); runAfterDismiss(openGallery); }}
 */
export const useAfterModalDismiss = () => {
  const pendingRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const action = pendingRef.current;
    pendingRef.current = null;
    action?.();
  }, []);

  const runAfterDismiss = useCallback(
    (action: () => void) => {
      pendingRef.current = action;
      // iOS calls onDismiss when the Modal is gone; the timer is only a safety net.
      // Android has no such problem but still waits for the fade to finish.
      timerRef.current = setTimeout(flush, Platform.OS === 'ios' ? 700 : 250);
    },
    [flush]
  );

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      pendingRef.current = null;
    },
    []
  );

  return { runAfterDismiss, onDismiss: flush };
};
