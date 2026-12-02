import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  AppState,
  AppStateStatus,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import {
  PermKey,
  PermState,
  PermStatus,
  isPermissionGranted,
  queryAllPermissions,
  requestSinglePermission,
} from '../../../utils/permissions';
import {
  registerPushDevice,
  setPushPreferenceEnabled,
} from '../../../services/pushNotificationService';

// ─── Permission badge mapping ─────────────────────────────────────────────────

function statusToBadge(status: PermStatus, key: PermKey): string {
  switch (status) {
    case 'always':
      return 'Always';
    case 'when_in_use':
      return 'While using';
    case 'allowed':
      return key === 'location' ? 'Always' : 'Allowed';
    case 'limited':
      return 'Selected photos';
    case 'not_asked':
      return 'Not asked';
    case 'denied':
      return 'Denied';
  }
}

function statusToBadgeType(
  status: PermStatus
): 'allowed' | 'limited' | 'denied' | 'not_asked' {
  if (status === 'allowed' || status === 'always' || status === 'when_in_use') {
    return 'allowed';
  }
  if (status === 'limited') return 'limited';
  if (status === 'denied') return 'denied';
  return 'not_asked';
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export interface PrivacyConsentScreenProps {
  onBack?: () => void;
  onConsentLedger?: () => void;
  onPrivacyNotice?: () => void;
  onDataRequests?: () => void;
  onPermissionPress?: (permission: string) => void;
}

export const PrivacyConsentScreen: React.FC<PrivacyConsentScreenProps> = ({
  onBack,
  onConsentLedger,
  onPrivacyNotice,
  onDataRequests,
  onPermissionPress,
}) => {
  const insets = useSafeAreaInsets();
  const appState = useRef<AppStateStatus>((AppState.currentState ?? 'active') as AppStateStatus);
  const pendingNotificationSettingsReturn = useRef(false);

  const [perms, setPerms] = useState<PermState>({
    location: 'not_asked',
    camera: 'not_asked',
    photos: 'not_asked',
    notifications: 'not_asked',
    microphone: 'not_asked',
  });

  const refresh = useCallback(async () => {
    const next = await queryAllPermissions();
    setPerms(next);
    return next;
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', async (next: AppStateStatus) => {
      if (
        appState.current.match(/inactive|background/) &&
        next === 'active'
      ) {
        const updated = await refresh();
        if (
          pendingNotificationSettingsReturn.current &&
          isPermissionGranted(updated.notifications)
        ) {
          await setPushPreferenceEnabled(true);
          registerPushDevice({ force: true, promptPermission: false });
        }
        pendingNotificationSettingsReturn.current = false;
      }
      appState.current = next;
    });
    return () => sub.remove();
  }, [refresh]);

  const handlePermissionTap = async (key: PermKey) => {
    onPermissionPress?.(key);
    const currentStatus = perms[key];

    if (currentStatus === 'not_asked') {
      const next = await requestSinglePermission(key);
      await refresh();
      if (key === 'notifications' && isPermissionGranted(next)) {
        await setPushPreferenceEnabled(true);
        registerPushDevice({ force: true, promptPermission: false });
        return;
      }
      if (next === 'denied') {
        if (key === 'notifications') {
          pendingNotificationSettingsReturn.current = true;
        }
        try {
          await Linking.openSettings();
        } catch {}
      }
      return;
    }

    if (key === 'notifications') {
      pendingNotificationSettingsReturn.current = true;
    }
    try {
      await Linking.openSettings();
    } catch {}
  };

  const permRows: Array<{
    key: keyof PermState;
    icon: string;
    title: string;
  }> = [
    { key: 'location', icon: 'map-pin', title: 'Location' },
    { key: 'camera', icon: 'camera', title: 'Camera' },
    { key: 'photos', icon: 'image', title: 'Photos' },
    { key: 'notifications', icon: 'bell', title: 'Notifications' },
    { key: 'microphone', icon: 'mic', title: 'Microphone' },
  ];

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <StatusBar barStyle="light-content" />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={onBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Privacy and consent</Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Options Card */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.navRow}
            onPress={onConsentLedger}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Consent ledger"
          >
            <View style={[styles.iconBox, { borderColor: '#6FD9A6' }]}>
              <Feather name="shield" size={18} color="#6FD9A6" />
            </View>
            <View style={styles.navInfo}>
              <Text style={styles.navTitle}>Consent ledger</Text>
              <Text style={styles.navSubtitle}>
                Every permission given, with dates
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.navRow}
            onPress={onPrivacyNotice}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Privacy notice"
          >
            <View style={[styles.iconBox, { borderColor: '#5B9BF1' }]}>
              <Feather name="file-text" size={18} color="#5B9BF1" />
            </View>
            <View style={styles.navInfo}>
              <Text style={styles.navTitle}>Privacy notice</Text>
              <Text style={styles.navSubtitle}>
                Version 1.2 · Updated 1 Oct 2026
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.navRow}
            onPress={onDataRequests}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Data requests"
          >
            <View style={[styles.iconBox, { borderColor: '#4ECDC4' }]}>
              <Feather name="download" size={18} color="#4ECDC4" />
            </View>
            <View style={styles.navInfo}>
              <Text style={styles.navTitle}>Data requests</Text>
              <Text style={styles.navSubtitle}>
                Export, correct or erase your data
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>
        </View>

        {/* Section: PERMISSIONS ON THIS PHONE */}
        <Text style={styles.sectionHeading}>PERMISSIONS ON THIS PHONE</Text>
        <Text style={styles.sectionSubheading}>
          Tap any permission to manage it in your device settings.
        </Text>

        <View style={styles.card}>
          {permRows.map((row, index) => {
            const status = perms[row.key];
            const badge = statusToBadge(status, row.key);
            const badgeType = statusToBadgeType(status);
            return (
              <React.Fragment key={row.key}>
                {index > 0 && <View style={styles.divider} />}
                <TouchableOpacity
                  style={styles.permRow}
                  onPress={() => handlePermissionTap(row.key)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.title}, ${badge}. Tap to open settings.`}
                >
                  <View style={styles.permIconBox}>
                    <Feather name={row.icon as any} size={18} color="#8A97AB" />
                  </View>
                  <Text style={styles.permTitle}>{row.title}</Text>
                  <View
                    style={[
                      styles.badge,
                      badgeType === 'allowed' && styles.badgeAllowed,
                      badgeType === 'limited' && styles.badgeLimited,
                      badgeType === 'denied' && styles.badgeDenied,
                      badgeType === 'not_asked' && styles.badgeNotAsked,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        badgeType === 'allowed' && styles.badgeAllowedText,
                        badgeType === 'limited' && styles.badgeLimitedText,
                        badgeType === 'denied' && styles.badgeDeniedText,
                        badgeType === 'not_asked' && styles.badgeNotAskedText,
                      ]}
                    >
                      {badge}
                    </Text>
                  </View>
                  <Feather
                    name="chevron-right"
                    size={18}
                    color="#5D6C83"
                    style={{ marginLeft: 8 }}
                  />
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </View>

        {/* Info Banner */}
        <View style={styles.infoBanner}>
          <Feather name="info" size={18} color="#8A97AB" style={{ marginRight: 12, marginTop: 2 }} />
          <Text style={styles.infoBannerText}>
            You can withdraw any consent at any time. Withdrawing stops future use.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: '#0B1A2F',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  topBarRightPlaceholder: {
    width: 44,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 24,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  navInfo: {
    flex: 1,
    marginLeft: 14,
  },
  navTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  navSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 72,
  },
  sectionHeading: {
    fontSize: 13,
    fontFamily: 'Roboto-Bold',
    color: '#8A97AB',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  sectionSubheading: {
    fontSize: 12.5,
    color: '#5D6C83',
    marginBottom: 12,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  permIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#354154',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  permTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginLeft: 14,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  badgeAllowed: {
    borderColor: '#6FDAA6',
    backgroundColor: 'transparent',
  },
  badgeAllowedText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#6FDAA6',
  },
  badgeLimited: {
    borderColor: '#38485C',
    backgroundColor: 'transparent',
  },
  badgeLimitedText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#CCD7E6',
  },
  badgeDenied: {
    borderColor: '#E06C75',
    backgroundColor: 'transparent',
  },
  badgeDeniedText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#E06C75',
  },
  badgeNotAsked: {
    borderColor: '#38485C',
    backgroundColor: 'transparent',
  },
  badgeNotAskedText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#CCD7E6',
  },
  badgeText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#8A97AB',
    lineHeight: 18,
  },
});
