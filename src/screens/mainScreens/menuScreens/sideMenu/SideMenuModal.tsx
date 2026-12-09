import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DRAWER_WIDTH, sideMenuStyles as styles } from './sideMenu.styles';
import type { SideMenuAction } from './sideMenuItems';
import SideMenuContent from './SideMenuContent';

export interface SideMenuModalProps {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  familyRole?: string;
  familyName?: string;
  avatarUrl?: string | null;
  avatarColor?: string | null;
  onSelectMyProfile?: () => void;
  onSelectNotifications?: () => void;
  onSelectPrivacyConsent?: () => void;
  onSelectSecurity?: () => void;
  onSelectSubscription?: () => void;
  onSelectAccount?: () => void;
  onSelectHelpSupport?: () => void;
  onSelectPolicies?: () => void;
  onSelectAbout?: () => void;
  onLogout?: () => void;
  /** Called once the drawer has finished sliding open (a good moment for network work). */
  onOpened?: () => void;
}

const OPEN_MS = 260;
const CLOSE_MS = 200;

/**
 * The side drawer. Why it is built this way (it used to stutter on Android):
 * - the Modal itself has no animation; the drawer slides and the dim fades on the
 *   native thread (useNativeDriver), so JS work can't make them stutter;
 * - status / navigation bars stay translucent, so the layout doesn't jump when it opens;
 * - on a row tap the drawer slides shut first and the screen opens after, instead of
 *   navigating while the Modal is still being torn down.
 */
export const SideMenuModal: React.FC<SideMenuModalProps> = (props) => {
  const { visible, onClose, onOpened, userName, familyRole, familyName, avatarUrl, avatarColor } =
    props;
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const closingRef = useRef(false);

  // Latest callbacks, so the handlers below never change and the memoised content never re-renders.
  const propsRef = useRef(props);
  propsRef.current = props;

  const animateTo = useCallback(
    (toValue: 0 | 1, done?: () => void) => {
      Animated.timing(progress, {
        toValue,
        duration: toValue === 1 ? OPEN_MS : CLOSE_MS,
        easing: toValue === 1 ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) done?.();
      });
    },
    [progress],
  );

  /** Slide shut, take the Modal down, then run `after` (e.g. open the chosen screen). */
  const closeThen = useCallback(
    (after?: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      animateTo(0, () => {
        closingRef.current = false;
        setMounted(false);
        propsRef.current.onClose();
        after?.();
      });
    },
    [animateTo],
  );

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      setMounted(true);
      animateTo(1, () => propsRef.current.onOpened?.());
    } else if (mounted && !closingRef.current) {
      // Closed from outside: still slide out before disappearing.
      closingRef.current = true;
      animateTo(0, () => {
        closingRef.current = false;
        setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleAction = useCallback(
    (action: SideMenuAction) => {
      const p = propsRef.current;
      const handlers: Record<SideMenuAction, (() => void) | undefined> = {
        myProfile: p.onSelectMyProfile,
        notifications: p.onSelectNotifications,
        privacyConsent: p.onSelectPrivacyConsent,
        security: p.onSelectSecurity,
        subscription: p.onSelectSubscription,
        account: p.onSelectAccount,
        helpSupport: p.onSelectHelpSupport,
        policies: p.onSelectPolicies,
        about: p.onSelectAbout,
        logout: p.onLogout,
      };
      closeThen(handlers[action]);
    },
    [closeThen],
  );

  const requestClose = useCallback(() => closeThen(), [closeThen]);

  if (!mounted) return null;

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-(DRAWER_WIDTH + 24), 0],
  });

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={requestClose}
    >
      <View style={styles.modalOverlay}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable
            style={styles.backdropPress}
            onPress={requestClose}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
          />
        </Animated.View>

        <Animated.View
          renderToHardwareTextureAndroid
          style={[
            styles.drawerContainer,
            {
              paddingTop: Math.max(insets.top, 16) + 12,
              paddingBottom: Math.max(insets.bottom, 16) + 10,
              transform: [{ translateX }],
            },
          ]}
        >
          <SideMenuContent
            userName={userName}
            familyRole={familyRole}
            familyName={familyName}
            avatarUrl={avatarUrl}
            avatarColor={avatarColor}
            onAction={handleAction}
          />
        </Animated.View>
      </View>
    </Modal>
  );
};

export default SideMenuModal;
