import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { SignOutDeviceModal } from './SignOutDeviceModal';
import AppDialog from '../../../components/AppDialog';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import Colors from '../../../units/Colors';
import { authServices, ActiveSession } from '../../../services/authServices';
import { handleSessionExpired } from '../../../services/sessionManager';

export interface DeviceSession {
  id: string;
  name: string;
  os: string;
  lastActive: string;
  isCurrent?: boolean;
  type: 'phone' | 'tablet' | 'desktop';
}

const getErrorMessage = (error: any, fallback: string): string => {
  const msg = error?.response?.data?.message;
  if (Array.isArray(msg)) {
    return msg.join(', ');
  }
  return typeof msg === 'string' && msg ? msg : fallback;
};

const formatLastActive = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 2) return 'Active now';
  if (diffMin < 60) return `Active ${diffMin} min ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Active ${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Active yesterday';
  if (diffDays < 7) return `Active ${diffDays} days ago`;
  return `Active ${date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
};

/**
 * The backend stores a free-text device label, e.g. "iPhone (iOS 18.1)",
 * "Pixel 8 (Android 15)" (sent by the app at login) or "Apple iPhone" / "Windows PC"
 * (derived from the User-Agent). Split it into a name and an OS when it has one.
 */
/**
 * Sessions created before the app sent a readable User-Agent carry the native one,
 * e.g. "HosynQ/1 CFNetwork/3860.600.12 Darwin/25.0.0" or "okhttp/4.9.2".
 * Turn those into a name a person recognises.
 */
export const prettifyDeviceLabel = (label: string): string => {
  const raw = label.trim();
  const app = raw.match(/^HosynQ\s*\((.+?);\s*(.+)\)$/i);
  if (app) {
    return `${app[1]} (${app[2]})`;
  }
  if (/CFNetwork|Darwin/i.test(raw)) {
    return /ipad/i.test(raw) ? 'iPad (iOS)' : 'iPhone (iOS)';
  }
  if (/okhttp|Dalvik/i.test(raw)) {
    return 'Android phone (Android)';
  }
  return raw;
};

export const mapSessionToDevice = (session: ActiveSession): DeviceSession => {
  const raw = prettifyDeviceLabel(session.deviceInfo || 'Unknown Device');
  const match = raw.match(/^(.*?)\s*\((.+)\)$/);
  const name = match ? match[1] : raw;
  const os = match ? match[2] : '';

  let type: DeviceSession['type'] = 'phone';
  if (/ipad|tablet/i.test(raw)) {
    type = 'tablet';
  } else if (/windows|mac|linux|browser|chrome|safari|firefox|postman|pc\b/i.test(raw)) {
    type = 'desktop';
  }

  return {
    id: session.id,
    name: name || 'Unknown Device',
    os,
    lastActive: session.isCurrent ? 'Active now' : formatLastActive(session.lastActiveAt),
    isCurrent: session.isCurrent,
    type,
  };
};

export interface DevicesSessionsScreenProps {
  onBack?: () => void;
}

export const DevicesSessionsScreen: React.FC<DevicesSessionsScreenProps> = ({ onBack }) => {
  const insets = useSafeAreaInsets();
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDeviceToSignOut, setSelectedDeviceToSignOut] = useState<DeviceSession | null>(null);
  const [signingOutDevice, setSigningOutDevice] = useState(false);
  const [showSignOutOthers, setShowSignOutOthers] = useState(false);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const currentDevice = devices.find((d) => d.isCurrent);
  const otherDevices = devices.filter((d) => !d.isCurrent);

  const loadSessions = useCallback(async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const sessions = await authServices.getSessions();
      setDevices(sessions.map(mapSessionToDevice));
      setLoadError(null);
    } catch (error: any) {
      setLoadError(getErrorMessage(error, 'We couldn’t load your devices. Please try again.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleConfirmSignOut = async () => {
    const device = selectedDeviceToSignOut;
    if (!device) return;
    setSigningOutDevice(true);
    try {
      const res = await authServices.revokeSession(device.id);
      setSelectedDeviceToSignOut(null);
      if (res?.isCurrentDevice) {
        // This phone's own session was revoked: nothing valid is left locally.
        await handleSessionExpired();
        return;
      }
      setDevices((prev) => prev.filter((d) => d.id !== device.id));
    } catch (error: any) {
      setSelectedDeviceToSignOut(null);
      if (error?.response?.status === 404) {
        // Already signed out elsewhere: just drop it from the list.
        setDevices((prev) => prev.filter((d) => d.id !== device.id));
      } else {
        setActionError(getErrorMessage(error, `We couldn’t sign out ${device.name}. Please try again.`));
      }
    } finally {
      setSigningOutDevice(false);
    }
  };

  const handleConfirmSignOutOthers = async () => {
    setSigningOutOthers(true);
    try {
      await authServices.logoutOthers();
      setDevices((prev) => prev.filter((d) => d.isCurrent));
      setShowSignOutOthers(false);
    } catch (error: any) {
      setShowSignOutOthers(false);
      setActionError(getErrorMessage(error, 'We couldn’t sign out your other devices. Please try again.'));
    } finally {
      setSigningOutOthers(false);
    }
  };

  const renderBody = () => {
    if (loading) {
      return (
        <View style={styles.centerState}>
          <CircleThreeDotsLoader size={28} dotSize={5} color={Colors.primary} />
        </View>
      );
    }

    if (loadError) {
      return (
        <View style={styles.centerState}>
          <Feather name="wifi-off" size={28} color="#8A97AB" />
          <Text style={styles.stateText}>{loadError}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => loadSessions()}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Retry loading devices"
          >
            <Text style={styles.retryBtnText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <>
        {/* Section: THIS DEVICE */}
        {currentDevice && (
          <>
            <Text style={styles.sectionHeading}>THIS DEVICE</Text>
            <View style={styles.card}>
              <View style={styles.deviceRow}>
                <View style={[styles.iconBox, styles.iconBoxCurrent]}>
                  <Feather
                    name={currentDevice.type === 'tablet' ? 'tablet' : 'smartphone'}
                    size={18}
                    color="#6FD9A6"
                  />
                </View>
                <View style={styles.deviceInfo}>
                  <Text style={styles.deviceTitle}>
                    {currentDevice.os ? `${currentDevice.name} · ${currentDevice.os}` : currentDevice.name}
                  </Text>
                  <Text style={styles.deviceSubtitle}>{currentDevice.lastActive}</Text>
                </View>
                <View style={styles.badgeThisPhone}>
                  <Text style={styles.badgeThisPhoneText}>This phone</Text>
                </View>
              </View>
            </View>
          </>
        )}

        {/* Section: OTHER DEVICES */}
        <Text style={styles.sectionHeading}>OTHER DEVICES</Text>
        {otherDevices.length > 0 ? (
          <View style={styles.card}>
            {otherDevices.map((device, idx) => {
              const iconName =
                device.type === 'desktop'
                  ? 'monitor'
                  : device.type === 'tablet'
                  ? 'tablet'
                  : 'smartphone';

              return (
                <React.Fragment key={device.id}>
                  {idx > 0 && <View style={styles.divider} />}
                  <View style={styles.deviceRow}>
                    <View style={[styles.iconBox, styles.iconBoxOther]}>
                      <Feather name={iconName} size={18} color="#8A97AB" />
                    </View>
                    <View style={styles.deviceInfo}>
                      <Text style={styles.deviceTitle}>
                        {device.os ? `${device.name} · ${device.os}` : device.name}
                      </Text>
                      {Boolean(device.lastActive) && (
                        <Text style={styles.deviceSubtitle}>{device.lastActive}</Text>
                      )}
                    </View>
                    <TouchableOpacity
                      onPress={() => setSelectedDeviceToSignOut(device)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Sign out ${device.name}`}
                    >
                      <Text style={styles.signOutLinkText}>Sign out</Text>
                    </TouchableOpacity>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        ) : (
          <View style={[styles.card, styles.emptyCard]}>
            <Text style={styles.deviceSubtitle}>
              You’re not signed in on any other device.
            </Text>
          </View>
        )}

        <Text style={styles.captionText}>
          Don’t recognise a device? Sign it out, then turn on App lock.
        </Text>
      </>
    );
  };

  const showBottomBar = !loading && !loadError && otherDevices.length > 0;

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

        <Text style={styles.topBarTitle}>Devices and sessions</Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 100 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadSessions(true)}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {renderBody()}
      </ScrollView>

      {/* Floating Bottom Button */}
      {showBottomBar && (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
          <TouchableOpacity
            style={styles.signOutAllBtn}
            onPress={() => setShowSignOutOthers(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Sign out of all other devices"
          >
            <Feather
              name="log-out"
              size={18}
              color="#F0923A"
              style={styles.signOutAllIcon}
            />
            <Text style={styles.signOutAllBtnText}>Sign out of all other devices</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Sign out one device */}
      <SignOutDeviceModal
        visible={!!selectedDeviceToSignOut}
        deviceName={selectedDeviceToSignOut?.name}
        loading={signingOutDevice}
        onClose={() => {
          if (!signingOutDevice) {
            setSelectedDeviceToSignOut(null);
          }
        }}
        onConfirmSignOut={handleConfirmSignOut}
      />

      {/* Sign out all other devices */}
      <AppDialog
        visible={showSignOutOthers}
        type="danger"
        iconName="log-out"
        iconColor={Colors.dangerCoral}
        iconCircleBorderColor="#334155"
        iconCircleBgColor="#1E293B"
        title="Sign out all other devices?"
        description={`You’ll stay signed in on this phone. ${otherDevices.length} other ${
          otherDevices.length === 1 ? 'device' : 'devices'
        } will need an OTP to sign back in.`}
        primaryButtonText="Sign out all"
        primaryButtonVariant="danger"
        primaryButtonLoading={signingOutOthers}
        onPrimaryPress={handleConfirmSignOutOthers}
        secondaryButtonText="Cancel"
        secondaryButtonColor={Colors.primary}
        onSecondaryPress={() => setShowSignOutOthers(false)}
        onClose={() => {
          if (!signingOutOthers) {
            setShowSignOutOthers(false);
          }
        }}
        closeOnBackdropPress={!signingOutOthers}
      />

      {/* Action failure */}
      <AppDialog
        visible={!!actionError}
        type="warning"
        title="Something went wrong"
        description={actionError || undefined}
        primaryButtonText="OK"
        onPrimaryPress={() => setActionError(null)}
        onClose={() => setActionError(null)}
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
    marginBottom: 24,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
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
  iconBoxCurrent: {
    borderColor: '#6FD9A6',
  },
  iconBoxOther: {
    borderColor: '#354154',
  },
  deviceInfo: {
    flex: 1,
    marginLeft: 14,
  },
  deviceTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  deviceSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  badgeThisPhone: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#6FD9A6',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeThisPhoneText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#6FD9A6',
  },
  signOutLinkText: {
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: '#F0923A',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 72,
  },
  captionText: {
    fontSize: 13,
    color: '#8A97AB',
    lineHeight: 18,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: '#0B1A2F',
    borderTopWidth: 1,
    borderTopColor: '#1F3352',
  },
  signOutAllBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#3A4555',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutAllBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 24,
  },
  stateText: {
    fontSize: 14,
    color: '#8A97AB',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 12,
    marginBottom: 20,
  },
  retryBtn: {
    height: 44,
    paddingHorizontal: 28,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#F0923A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0923A',
  },
  emptyCard: {
    paddingHorizontal: 16,
    paddingVertical: 18,
  },
  signOutAllIcon: {
    marginRight: 10,
    transform: [{ scaleX: -1 }],
  },
});
