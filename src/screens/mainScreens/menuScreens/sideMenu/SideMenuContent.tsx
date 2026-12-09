import React, { memo } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { resolveAvatarBgColor } from '../profileHelpers';
import { sideMenuStyles as styles } from './sideMenu.styles';
import { SIDE_MENU_ITEMS, type SideMenuAction } from './sideMenuItems';
import SideMenuItem from './SideMenuItem';

export interface SideMenuContentProps {
  userName?: string;
  familyRole?: string;
  familyName?: string;
  avatarUrl?: string | null;
  avatarColor?: string | null;
  onAction: (action: SideMenuAction) => void;
}

/** What is inside the drawer. Kept apart from the sliding shell so the animation never re-renders it. */
const SideMenuContent: React.FC<SideMenuContentProps> = ({
  userName,
  familyRole,
  familyName,
  avatarUrl,
  avatarColor,
  onAction,
}) => {
  const displayName = userName || 'Your profile';
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'U';
  const subtitle =
    familyRole && familyName
      ? `${familyRole} · ${familyName}`
      : familyName || familyRole || 'Personal account';

  return (
    <>
      {/* User Profile Header */}
      <TouchableOpacity
        style={styles.profileHeader}
        onPress={() => onAction('myProfile')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="View profile"
      >
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatarImage} fadeDuration={0} />
        ) : (
          <View style={[styles.avatarCircle, { backgroundColor: resolveAvatarBgColor(avatarColor) }]}>
            <Text style={styles.avatarText}>{avatarInitial}</Text>
          </View>
        )}
        <View style={styles.profileInfo}>
          <Text style={styles.userName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.familySubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <Feather name="chevron-right" size={18} color="#8A97AB" />
      </TouchableOpacity>

      {/* HosynQ Premium Banner */}
      <TouchableOpacity
        style={styles.premiumCard}
        onPress={() => onAction('subscription')}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Manage HosynQ Premium"
      >
        <View style={styles.premiumIconBox}>
          <Feather name="award" size={20} color="#F0923A" />
        </View>
        <View style={styles.premiumContent}>
          <Text style={styles.premiumTitle}>HosynQ Premium</Text>
          <Text style={styles.premiumSubtitle}>Free trial · 9 days left</Text>
        </View>
        <Text style={styles.premiumManageText}>Manage</Text>
      </TouchableOpacity>

      {/* Navigation rows */}
      <ScrollView
        style={styles.menuScroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.menuScrollContent}
      >
        {SIDE_MENU_ITEMS.map((item) => (
          <SideMenuItem key={item.action} {...item} onPress={onAction} />
        ))}
      </ScrollView>

      {/* Log out & footer */}
      <View style={styles.bottomSection}>
        <TouchableOpacity
          style={styles.logoutRow}
          onPress={() => onAction('logout')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Log out"
        >
          <Feather name="log-out" size={18} color="#F0923A" />
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>

        <Text style={styles.versionText}>HosynQ 1.0.0 · ROOV Platforms</Text>
      </View>
    </>
  );
};

export default memo(SideMenuContent);
