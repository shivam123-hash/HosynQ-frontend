import React, { memo, ReactNode } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  useWindowDimensions,
} from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../units/Colors';
import ImagePath from '../units/ImagePath';
import {
  resolveAvatarBgColor,
  useOptionalRedux,
} from '../screens/mainScreens/menuScreens/profileHelpers';

const DEFAULT_AVATAR = require('../assets/image/default_avatar.png');

// Wordmark is 200x54. Width follows the screen but stays inside the gap
// between the avatar and the right icons on small phones.
const LOGO_ASPECT = 200 / 54;
const LOGO_MIN_WIDTH = 84;
const LOGO_MAX_WIDTH = 116;
export const getHeaderLogoWidth = (screenWidth: number) =>
  Math.round(
    Math.min(LOGO_MAX_WIDTH, Math.max(LOGO_MIN_WIDTH, screenWidth * 0.26)),
  );

export interface AppTopBarProps {
  userAvatarBg?: string;
  userInitial?: string;
  avatarUrl?: string | null;
  avatarSource?: any;
  hasUnreadNotifications?: boolean;
  unreadCount?: number;
  onAvatarPress?: () => void;
  onExplorePress?: () => void;
  onNotificationsPress?: () => void;
  onMenuPress?: () => void;
  onCompassPress?: () => void;
  /** Replaces the avatar on the left (e.g. a back button). */
  leftComponent?: ReactNode;
}

const AppTopBar: React.FC<AppTopBarProps> = ({
  userAvatarBg,
  userInitial,
  avatarUrl,
  avatarSource,
  hasUnreadNotifications = false,
  unreadCount,
  onAvatarPress,
  onExplorePress,
  onNotificationsPress,
  onMenuPress,
  onCompassPress,
  leftComponent,
}) => {
  const { width: screenWidth } = useWindowDimensions();
  // The bell shows how many are unread (from GET /home HEADER.unreadNotifications,
  // kept in the notifications slice). Without a count it falls back to the dot.
  const count = typeof unreadCount === 'number' && unreadCount > 0 ? Math.floor(unreadCount) : 0;
  const badgeText = count > 99 ? '99+' : String(count);
  const logoWidth = getHeaderLogoWidth(screenWidth);
  const { state: reduxState } = useOptionalRedux();
  const authUser = reduxState?.auth?.user;

  const resolvedAvatarUrl =
    avatarUrl !== undefined ? avatarUrl : authUser?.avatarUrl ?? null;
  const resolvedAvatarBg =
    userAvatarBg ??
    (authUser?.avatarColor
      ? resolveAvatarBgColor(authUser.avatarColor)
      : '#1E293B');
  const resolvedInitial =
    userInitial ??
    ((authUser?.fullName || '').trim().charAt(0).toUpperCase() || 'P');

  const handleAvatarPress = onAvatarPress || onMenuPress || onExplorePress;

  return (
    <View style={styles.container}>
      {/* Left: custom component (e.g. back button) or User Avatar Button (Tapping opens menu) */}
      {leftComponent ? (
        <View style={styles.leftSlot}>{leftComponent}</View>
      ) : (
      <TouchableOpacity
        onPress={handleAvatarPress}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        style={styles.avatarButton}
      >
        {avatarSource ? (
          <Image source={avatarSource} style={styles.avatarImage} />
        ) : resolvedAvatarUrl ? (
          <Image source={{ uri: resolvedAvatarUrl }} style={styles.avatarImage} />
        ) : authUser?.fullName || authUser?.avatarColor ? (
          <View
            style={[
              styles.avatarFallback,
              { backgroundColor: resolvedAvatarBg },
            ]}
          >
            <Text style={styles.avatarInitial}>{resolvedInitial}</Text>
          </View>
        ) : DEFAULT_AVATAR ? (
          <Image source={DEFAULT_AVATAR} style={styles.avatarImage} />
        ) : (
          <View
            style={[
              styles.avatarFallback,
              { backgroundColor: resolvedAvatarBg },
            ]}
          >
            <Text style={styles.avatarInitial}>{resolvedInitial}</Text>
          </View>
        )}
      </TouchableOpacity>
      )}

      {/* Center Brand Title */}
      <View style={styles.brandContainer} pointerEvents="none">
        <Image
          source={ImagePath.hosynqNameLogo}
          style={{ width: logoWidth, height: logoWidth / LOGO_ASPECT }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="HosynQ"
          testID="app-top-bar-logo"
        />
      </View>

      {/* Right Actions: Compass & Notification Bell */}
      <View style={styles.rightActions}>
        <TouchableOpacity
          onPress={onCompassPress || onExplorePress}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Compass"
          style={styles.iconButton}
        >
          <Feather name="compass" size={24} color={Colors.white} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onNotificationsPress}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
          style={styles.iconButton}
        >
          <Feather name="bell" size={22} color={Colors.white} />
          {count > 0 ? (
            <View style={styles.countBadge} testID="notification-count-badge">
              <Text
                style={styles.countBadgeText}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {badgeText}
              </Text>
            </View>
          ) : hasUnreadNotifications && unreadCount === undefined ? (
            <View style={styles.badgeDot} />
          ) : null}
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default memo(AppTopBar);

const styles = StyleSheet.create({
  container: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: Colors.background,
  },
  avatarButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.avatarPlaceholderBg,
    zIndex: 1,
  },
  leftSlot: {
    zIndex: 1,
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  brandContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    zIndex: 1,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  countBadge: {
    position: 'absolute',
    top: 0,
    left: 18,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: Colors.background, // separates the badge from the bell
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontFamily: 'Roboto-Bold',
    color: '#0B1A2F',
    includeFontPadding: false,
    textAlign: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
});
