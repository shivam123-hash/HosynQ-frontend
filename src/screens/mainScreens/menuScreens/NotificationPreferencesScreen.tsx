import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  StatusBar,
  AppState,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import {
  checkPushSystemPermission,
  registerPushDevice,
  setPushPreferenceEnabled,
} from '../../../services/pushNotificationService';
import notificationServices, {
  type NotificationGroupKey,
  type NotificationPreferencesResponse,
  type QuietHoursSettings,
  type UpdateNotificationPreferencesPayload,
} from '../../../services/notificationServices';
import { QuietHoursModal, formatQuietTime } from './QuietHoursModal';

export interface NotificationPreferencesScreenProps {
  onBack?: () => void;
  /** Phone-level permission lives in Privacy and consent. */
  onOpenPrivacyConsent?: () => void;
  /** Optional override; by default the Quiet hours modal opens. */
  onQuietHoursPress?: () => void;
}

type Preferences = Omit<NotificationPreferencesResponse, 'success'>;

const DEFAULT_PREFERENCES: Preferences = {
  pushOnThisPhone: true,
  groups: {
    TASKS: true,
    EVENTS: true,
    CHAT: true,
    PULSE: true,
    LOCATION: true,
    BRIEF: true,
    RENEWALS: true,
  },
  quietHours: { enabled: true, start: '22:00', end: '07:00' },
};

const GROUP_ROWS: { key: NotificationGroupKey; title: string; subtitle: string }[] = [
  { key: 'TASKS', title: 'Tasks', subtitle: 'Assigned to you, due and overdue' },
  { key: 'EVENTS', title: 'Events and reminders', subtitle: 'Before events start' },
  { key: 'CHAT', title: 'Family chat', subtitle: 'New messages and mentions' },
  { key: 'PULSE', title: 'Pulse', subtitle: 'Moods, polls and appreciations' },
  { key: 'LOCATION', title: 'Location', subtitle: 'Arrivals and departures' },
  { key: 'BRIEF', title: 'AI brief', subtitle: 'Every day at 7:00 AM' },
  { key: 'RENEWALS', title: 'Renewals and bills', subtitle: 'From Family Vault' },
];

const toPreferences = (res: NotificationPreferencesResponse): Preferences => ({
  pushOnThisPhone: res.pushOnThisPhone ?? null,
  groups: { ...DEFAULT_PREFERENCES.groups, ...(res.groups || {}) },
  quietHours: { ...DEFAULT_PREFERENCES.quietHours, ...(res.quietHours || {}) },
});

const errorMessage = (err: any) =>
  err?.response?.data?.message || err?.message || 'Please try again.';

/**
 * MNU-03 · Notification settings (GET / PATCH notifications/preferences).
 *
 * Two independent gates decide whether a push shows on this phone:
 *  1. Phone permission (iOS/Android) — managed in Privacy and consent.
 *  2. These in-app switches (server side).
 * When the phone permission is off nothing can show, so every switch is shown
 * off and disabled — without saving that to the server, so the user's choices
 * come back as they were once permission is allowed again.
 */
export const NotificationPreferencesScreen: React.FC<NotificationPreferencesScreenProps> = ({
  onBack,
  onOpenPrivacyConsent,
  onQuietHoursPress,
}) => {
  const insets = useSafeAreaInsets();

  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [loading, setLoading] = useState(true);
  const [systemGranted, setSystemGranted] = useState(true);
  const [savingQuietHours, setSavingQuietHours] = useState(false);
  const [quietHoursVisible, setQuietHoursVisible] = useState(false);
  const mountedRef = useRef(true);
  const registerAttemptedRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const granted = await checkPushSystemPermission();
      if (!mountedRef.current) return;
      setSystemGranted(granted);

      let res = await notificationServices.getPreferences();

      // Permission is allowed but this phone isn't registered yet (e.g. it was
      // just allowed in phone settings): register once, then read again.
      if (granted && res.pushOnThisPhone === null && !registerAttemptedRef.current) {
        registerAttemptedRef.current = true;
        await setPushPreferenceEnabled(true);
        await registerPushDevice({ force: true, promptPermission: false });
        res = await notificationServices.getPreferences();
      }

      if (mountedRef.current) setPrefs(toPreferences(res));
    } catch (err: any) {
      console.warn('[NotificationPreferences] Failed to load preferences:', errorMessage(err));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    // Coming back from phone settings: permission may have changed.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        registerAttemptedRef.current = false;
        load();
      }
    });
    return () => {
      mountedRef.current = false;
      sub.remove();
    };
  }, [load]);

  /** Optimistic update → PATCH only what changed → adopt the server's answer (or roll back). */
  const savePatch = async (
    payload: UpdateNotificationPreferencesPayload,
    optimistic: (prev: Preferences) => Preferences
  ) => {
    const previous = prefs;
    setPrefs(optimistic);
    try {
      const res = await notificationServices.updatePreferences(payload);
      if (mountedRef.current) setPrefs(toPreferences(res));
      return true;
    } catch (err: any) {
      if (mountedRef.current) setPrefs(previous);
      Alert.alert('Could not update', errorMessage(err));
      return false;
    }
  };

  const handlePushToggle = (next: boolean) => {
    savePatch({ pushOnThisPhone: next }, (prev) => ({ ...prev, pushOnThisPhone: next }));
  };

  const handleGroupToggle = (key: NotificationGroupKey, next: boolean) => {
    savePatch({ groups: { [key]: next } }, (prev) => ({
      ...prev,
      groups: { ...prev.groups, [key]: next },
    }));
  };

  const handleSaveQuietHours = async (next: QuietHoursSettings) => {
    setSavingQuietHours(true);
    const ok = await savePatch({ quietHours: next }, (prev) => ({ ...prev, quietHours: next }));
    if (mountedRef.current) {
      setSavingQuietHours(false);
      if (ok) setQuietHoursVisible(false);
    }
  };

  // Phone permission off → nothing can show; display everything off + disabled.
  const phoneBlocked = !systemGranted;
  const phoneNotRegistered = !phoneBlocked && prefs.pushOnThisPhone === null;
  const pushOn = !phoneBlocked && prefs.pushOnThisPhone === true;
  const groupsDisabled = loading || !pushOn;

  const pushSubtitle = phoneBlocked
    ? 'Off · not allowed on this phone'
    : phoneNotRegistered
      ? 'Setting up this phone…'
      : pushOn
        ? 'On for this phone'
        : 'Off for this phone';

  const quietHoursText = prefs.quietHours.enabled
    ? `${formatQuietTime(prefs.quietHours.start)} to ${formatQuietTime(prefs.quietHours.end)}`
    : 'Off';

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

        <Text style={styles.topBarTitle}>Notifications</Text>

        <View style={styles.topBarRightPlaceholder}>
          {loading && <ActivityIndicator size="small" color="#8A97AB" />}
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Phone permission off: explain + route to Privacy and consent */}
        {phoneBlocked && (
          <TouchableOpacity
            style={styles.blockedBanner}
            onPress={onOpenPrivacyConsent}
            disabled={!onOpenPrivacyConsent}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Allow notifications in Privacy and consent"
          >
            <Feather name="bell-off" size={18} color="#F0923A" />
            <View style={styles.blockedInfo}>
              <Text style={styles.blockedTitle}>Notifications are off on this phone</Text>
              <Text style={styles.blockedText}>
                Allow them in Privacy and consent to turn these on.
              </Text>
            </View>
            {onOpenPrivacyConsent && (
              <Feather name="chevron-right" size={18} color="#F0923A" />
            )}
          </TouchableOpacity>
        )}

        {/* Master Push Notifications Card */}
        <View style={styles.masterCard}>
          <View style={styles.masterIconBox}>
            <Feather name="bell" size={20} color="#F0923A" />
          </View>
          <View style={styles.masterInfo}>
            <Text style={styles.masterTitle}>Push notifications</Text>
            <Text style={styles.masterSubtitle}>{pushSubtitle}</Text>
          </View>
          <Switch
            value={pushOn}
            onValueChange={handlePushToggle}
            disabled={loading || phoneBlocked || phoneNotRegistered}
            trackColor={{ false: '#1F3352', true: '#F0923A' }}
            thumbColor="#FFFFFF"
            ios_backgroundColor="#1F3352"
            accessibilityLabel="Push notifications on this phone"
          />
        </View>

        {/* Section: WHAT TO NOTIFY */}
        <Text style={styles.sectionHeading}>WHAT TO NOTIFY</Text>
        <View style={styles.card}>
          {GROUP_ROWS.map((row, index) => (
            <React.Fragment key={row.key}>
              {index > 0 && <View style={styles.divider} />}
              <ToggleRow
                title={row.title}
                subtitle={row.subtitle}
                value={!phoneBlocked && prefs.groups[row.key]}
                onValueChange={(next) => handleGroupToggle(row.key, next)}
                disabled={groupsDisabled}
              />
            </React.Fragment>
          ))}
        </View>

        {/* Quiet Hours Card */}
        <TouchableOpacity
          style={[styles.quietHoursCard, phoneBlocked && styles.dimmed]}
          onPress={onQuietHoursPress || (() => setQuietHoursVisible(true))}
          disabled={loading || phoneBlocked}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Quiet hours ${quietHoursText}`}
        >
          <View style={styles.quietIconBox}>
            <Feather name="clock" size={20} color="#8A97AB" />
          </View>
          <View style={styles.quietInfo}>
            <Text style={styles.quietLabel}>Quiet hours</Text>
            <Text style={styles.quietValue}>{quietHoursText}</Text>
          </View>
          <Feather name="chevron-right" size={20} color="#5D6C83" />
        </TouchableOpacity>
      </ScrollView>

      <QuietHoursModal
        visible={quietHoursVisible}
        value={prefs.quietHours}
        saving={savingQuietHours}
        onClose={() => setQuietHoursVisible(false)}
        onSave={handleSaveQuietHours}
      />
    </View>
  );
};

interface ToggleRowProps {
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}) => (
  <View style={[styles.row, disabled && styles.dimmed]}>
    <View style={styles.rowInfo}>
      <Text style={styles.rowTitle}>{title}</Text>
      <Text style={styles.rowSubtitle}>{subtitle}</Text>
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: '#1F3352', true: '#F0923A' }}
      thumbColor="#FFFFFF"
      ios_backgroundColor="#1F3352"
    />
  </View>
);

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
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.5,
  },
  blockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(240, 146, 58, 0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(240, 146, 58, 0.45)',
    padding: 14,
    marginBottom: 16,
  },
  blockedInfo: {
    flex: 1,
  },
  blockedTitle: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  blockedText: {
    fontSize: 12.5,
    color: '#8A97AB',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  masterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
    marginBottom: 24,
  },
  masterIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#F0923A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  masterInfo: {
    flex: 1,
    marginLeft: 14,
  },
  masterTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  masterSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  sectionHeading: {
    fontSize: 13,
    fontFamily: 'Roboto-Bold',
    color: '#8A97AB',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowInfo: {
    flex: 1,
    marginRight: 14,
  },
  rowTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  rowSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 16,
  },
  quietHoursCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
  },
  quietIconBox: {
    width: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  quietInfo: {
    flex: 1,
    marginLeft: 10,
  },
  quietLabel: {
    fontSize: 12,
    color: '#8A97AB',
    marginBottom: 3,
  },
  quietValue: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
});
