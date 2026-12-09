import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  StatusBar,
  Alert,
  Platform,
} from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { AppDialog } from '../../../components';
import { AuthMeUser, authServices } from '../../../services/authServices';
import { updateBasicProfile } from '../../../redux/features/baseProfileSet/baseProfileSlice';
import { useOptionalRedux } from './profileHelpers';
import appLockService, { AppLockMethod } from '../../../units/AppLockService';

const unlockMethodLabel = (method: AppLockMethod): string => {
  switch (method) {
    case 'facelock':
      return Platform.OS === 'ios' ? 'Face ID' : 'Face unlock';
    case 'pattern':
      return 'Pattern';
    case 'device':
      return 'Phone screen lock';
    case 'fingerprint':
    default:
      return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
  }
};

const unlockMethodIcon = (method: AppLockMethod) =>
  method === 'facelock' ? 'smile' : method === 'pattern' ? 'activity' : method === 'device' ? 'key' : 'eye';

const devicesSubtitle = (count: number | null): string => {
  if (count === null) return 'See where you’re signed in';
  if (count <= 1) return 'Only this phone is signed in';
  return `${count} devices signed in`;
};

export interface SecurityScreenProps {
  onBack?: () => void;
  onUnlockMethodPress?: () => void;
  onDevicesSessionsPress?: () => void;
  onToggleHideSensitiveNumbers?: (nextValue: boolean) => Promise<void> | void;
}

export const SecurityScreen: React.FC<SecurityScreenProps> = ({
  onBack,
  onUnlockMethodPress,
  onDevicesSessionsPress,
  onToggleHideSensitiveNumbers,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch } = useOptionalRedux();
  const authUser = (reduxState?.auth?.user as AuthMeUser | null) ?? null;

  // The real lock method saved on this phone; null = app lock is off.
  const [lockMethod, setLockMethod] = useState<AppLockMethod | null>(null);
  const appLockEnabled = lockMethod !== null;
  const navigation = useContext(NavigationContext);
  // Signed-in device count from GET auth/sessions; null = not loaded / failed.
  const [deviceCount, setDeviceCount] = useState<number | null>(null);
  const [hideSensitiveNumbers, setHideSensitiveNumbers] = useState<boolean>(
    authUser?.hideSensitiveNumbers ?? true
  );
  const [updatingMasking, setUpdatingMasking] = useState(false);
  const [errorDialog, setErrorDialog] = useState<{
    visible: boolean;
    message: string;
  }>({
    visible: false,
    message: '',
  });

  const refreshLockMethod = useCallback(() => {
    appLockService.getMethod().then(setLockMethod).catch(() => setLockMethod(null));
  }, []);

  const refreshDeviceCount = useCallback(() => {
    authServices
      .getSessions()
      .then((sessions) => setDeviceCount(sessions.length))
      .catch(() => setDeviceCount(null));
  }, []);

  // Read both on open and every time the user comes back here
  // (e.g. from Unlock method, or after signing a device out).
  useEffect(() => {
    const refresh = () => {
      refreshLockMethod();
      refreshDeviceCount();
    };
    refresh();
    if (!navigation) return;
    return navigation.addListener('focus', refresh);
  }, [navigation, refreshLockMethod, refreshDeviceCount]);

  const handleToggleAppLock = (nextValue: boolean) => {
    if (nextValue) {
      // Turning on needs a method; it switches on once one is saved there.
      onUnlockMethodPress?.();
      return;
    }
    Alert.alert(
      'Turn off app lock?',
      'HosynQ will open without asking to unlock. Your saved pattern will be removed from this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Turn off',
          style: 'destructive',
          onPress: async () => {
            await appLockService.clear();
            refreshLockMethod();
          },
        },
      ],
    );
  };

  useEffect(() => {
    if (typeof authUser?.hideSensitiveNumbers === 'boolean') {
      setHideSensitiveNumbers(authUser.hideSensitiveNumbers);
    }
  }, [authUser?.hideSensitiveNumbers]);

  const handleToggleMasking = async (nextValue: boolean) => {
    if (updatingMasking) return;
    const prevValue = hideSensitiveNumbers;
    setHideSensitiveNumbers(nextValue);

    if (onToggleHideSensitiveNumbers) {
      setUpdatingMasking(true);
      try {
        await onToggleHideSensitiveNumbers(nextValue);
      } catch (err: any) {
        setHideSensitiveNumbers(prevValue);
        setErrorDialog({
          visible: true,
          message:
            typeof err === 'string'
              ? err
              : err?.message || 'Unable to update sensitive number masking.',
        });
      } finally {
        setUpdatingMasking(false);
      }
      return;
    }

    if (!dispatch) return;

    setUpdatingMasking(true);
    try {
      await dispatch(
        updateBasicProfile({ hideSensitiveNumbers: nextValue })
      ).unwrap();
    } catch (err: any) {
      setHideSensitiveNumbers(prevValue);
      setErrorDialog({
        visible: true,
        message:
          typeof err === 'string'
            ? err
            : 'Unable to update sensitive number masking. Please try again.',
      });
    } finally {
      setUpdatingMasking(false);
    }
  };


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

        <Text style={styles.topBarTitle}>Security</Text>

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
        {/* Protected Account Banner */}
        <View style={styles.protectedBanner}>
          <Feather name="shield" size={18} color="#6FD9A6" style={{ marginRight: 10 }} />
          <Text style={styles.protectedBannerText}>
            Your account is well protected.
          </Text>
        </View>

        {/* Card 1: App lock */}
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>App lock</Text>
              <Text style={styles.rowSubtitle}>
                Ask to unlock when HosynQ opens
              </Text>
            </View>
            <Switch
              value={appLockEnabled}
              onValueChange={handleToggleAppLock}
              accessibilityLabel="App lock"
              trackColor={{ false: '#1F3352', true: '#F0923A' }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#1F3352"
            />
          </View>

          {lockMethod && (
            <>
              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.navRow}
                onPress={onUnlockMethodPress}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Unlock with ${unlockMethodLabel(lockMethod)}`}
              >
                <View style={styles.rowIconBox}>
                  <Feather name={unlockMethodIcon(lockMethod)} size={18} color="#8A97AB" />
                </View>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowLabel}>Unlock with</Text>
                  <Text style={styles.rowValue}>{unlockMethodLabel(lockMethod)}</Text>
                </View>
                <Feather name="chevron-right" size={18} color="#5D6C83" />
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Card 2: Devices and Sessions */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.navRow}
            onPress={onDevicesSessionsPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Devices and sessions, ${devicesSubtitle(deviceCount)}`}
          >
            <View style={styles.iconBox}>
              <Feather name="smartphone" size={18} color="#8A97AB" />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>Devices and sessions</Text>
              <Text style={styles.rowSubtitle}>{devicesSubtitle(deviceCount)}</Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>
        </View>

        {/* Card 3: Masking */}
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>Hide sensitive numbers</Text>
              <Text style={styles.rowSubtitle}>
                Masks Aadhaar, PAN and policy numbers
              </Text>
            </View>
            <Switch
              value={hideSensitiveNumbers}
              onValueChange={handleToggleMasking}
              disabled={updatingMasking}
              trackColor={{ false: '#1F3352', true: '#F0923A' }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#1F3352"
              accessibilityLabel="Hide sensitive numbers"
            />
          </View>
        </View>
      </ScrollView>

      <AppDialog
        asModal={false}
        visible={errorDialog.visible}
        type="warning"
        title="Could not update setting"
        description={errorDialog.message}
        primaryButtonText="OK"
        onPrimaryPress={() =>
          setErrorDialog({ visible: false, message: '' })
        }
        onClose={() =>
          setErrorDialog({ visible: false, message: '' })
        }
      />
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
    paddingTop: 8,
  },
  protectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F291E',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#265C3E',
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 20,
  },
  protectedBannerText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 18,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowIconBox: {
    width: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#354154',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  rowInfo: {
    flex: 1,
    marginLeft: 10,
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
  rowLabel: {
    fontSize: 12,
    color: '#8A97AB',
    marginBottom: 3,
  },
  rowValue: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 16,
  },
});
