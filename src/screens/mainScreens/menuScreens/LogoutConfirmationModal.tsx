import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import AppDialog from '../../../components/AppDialog';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import Colors from '../../../units/Colors';
import { authServices } from '../../../services/authServices';
import { DeviceSession, mapSessionToDevice } from './DevicesSessionsScreen';

export interface LogoutOptions {
  /** true → sign out of every device (POST auth/logout-all), false → only this device */
  allDevices: boolean;
  /**
   * Other devices picked from the list to sign out as well (DELETE auth/sessions/:id each),
   * on top of this one. Ignored when `allDevices` is true.
   */
  sessionIds?: string[];
}

export interface LogoutConfirmationModalProps {
  visible: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirmLogout: (options: LogoutOptions) => void;
}

const DEVICE_ICON: Record<DeviceSession['type'], 'smartphone' | 'tablet' | 'monitor'> = {
  phone: 'smartphone',
  tablet: 'tablet',
  desktop: 'monitor',
};

export const LogoutConfirmationModal: React.FC<LogoutConfirmationModalProps> = ({
  visible,
  loading = false,
  onClose,
  onConfirmLogout,
}) => {
  // Where this account is signed in (GET auth/sessions). null = not loaded (or failed).
  const [devices, setDevices] = useState<DeviceSession[] | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Fallback when the list can't be loaded: the old single "all my other devices" switch.
  const [allDevicesFallback, setAllDevicesFallback] = useState(false);

  // Every open: the safer default (this device only) and a fresh list.
  useEffect(() => {
    if (!visible) return;
    setSelectedIds([]);
    setAllDevicesFallback(false);
    setDevices(null);
    let cancelled = false;
    setLoadingDevices(true);
    authServices
      .getSessions()
      .then((sessions) => {
        if (!cancelled) setDevices(sessions.map(mapSessionToDevice));
      })
      .catch(() => {
        if (!cancelled) setDevices(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDevices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const currentDevice = devices?.find((d) => d.isCurrent);
  const otherDevices = devices?.filter((d) => !d.isCurrent) || [];
  const allOthersSelected = otherDevices.length > 0 && selectedIds.length === otherDevices.length;
  const listShown = devices !== null && !loadingDevices;

  const toggleDevice = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleAll = () =>
    setSelectedIds(allOthersSelected ? [] : otherDevices.map((d) => d.id));

  const signsOutEverywhere = listShown ? allOthersSelected : allDevicesFallback;
  const primaryText = signsOutEverywhere
    ? 'Log out everywhere'
    : listShown && selectedIds.length > 0
      ? `Log out of ${selectedIds.length + 1} devices`
      : 'Log out';

  const handleConfirm = () => {
    if (signsOutEverywhere) {
      onConfirmLogout({ allDevices: true });
    } else if (listShown && selectedIds.length > 0) {
      onConfirmLogout({ allDevices: false, sessionIds: selectedIds });
    } else {
      onConfirmLogout({ allDevices: false });
    }
  };

  const renderCheckbox = (checked: boolean, locked = false) => (
    <View style={[styles.checkbox, checked && styles.checkboxChecked, locked && styles.checkboxLocked]}>
      {checked && <Feather name="check" size={14} color={Colors.white} />}
    </View>
  );

  const renderDeviceRow = (device: DeviceSession, isCurrent: boolean) => {
    const checked = isCurrent || selectedIds.includes(device.id);
    const subtitle = [device.os, device.lastActive].filter(Boolean).join(' · ');
    return (
      <TouchableOpacity
        key={device.id}
        style={styles.deviceRow}
        onPress={() => !isCurrent && toggleDevice(device.id)}
        activeOpacity={isCurrent ? 1 : 0.7}
        disabled={loading || isCurrent}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled: isCurrent }}
        accessibilityLabel={isCurrent ? `${device.name}, this device` : `Also log out of ${device.name}`}
      >
        {renderCheckbox(checked, isCurrent)}
        <View style={styles.deviceIcon}>
          <Feather name={DEVICE_ICON[device.type]} size={16} color={Colors.textSecondaryMuted} />
        </View>
        <View style={styles.deviceText}>
          <Text style={styles.deviceName} numberOfLines={1}>
            {device.name}
            {isCurrent ? <Text style={styles.thisDevice}>  · This device</Text> : null}
          </Text>
          {subtitle ? (
            <Text style={styles.deviceSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  const renderDevices = () => {
    if (loadingDevices) {
      return (
        <View style={styles.loadingBox} testID="logout-devices-loading">
          <CircleThreeDotsLoader size={22} dotSize={4} color={Colors.primary} />
        </View>
      );
    }

    if (!listShown) {
      // Couldn't load the list: keep the simple switch so logging out everywhere still works.
      return (
        <TouchableOpacity
          style={styles.optionRow}
          onPress={() => setAllDevicesFallback((prev) => !prev)}
          activeOpacity={0.7}
          disabled={loading}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: allDevicesFallback }}
          accessibilityLabel="Also log out of all my other devices"
        >
          {renderCheckbox(allDevicesFallback)}
          <Text style={styles.optionText}>Also log out of all my other devices</Text>
        </TouchableOpacity>
      );
    }

    return (
      <View style={styles.devicesBox}>
        <Text style={styles.sectionLabel}>WHERE YOU’RE SIGNED IN</Text>
        <ScrollView style={styles.devicesList} nestedScrollEnabled>
          {currentDevice ? renderDeviceRow(currentDevice, true) : null}
          {otherDevices.map((d) => renderDeviceRow(d, false))}
        </ScrollView>

        {otherDevices.length > 1 ? (
          <TouchableOpacity
            style={styles.selectAllRow}
            onPress={toggleAll}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={allOthersSelected ? 'Keep my other devices signed in' : 'Select all devices'}
          >
            <Text style={styles.selectAllText}>
              {allOthersSelected ? 'Keep other devices signed in' : 'Select all devices'}
            </Text>
          </TouchableOpacity>
        ) : null}

        {otherDevices.length === 0 ? (
          <Text style={styles.onlyHereText}>You’re only signed in on this device.</Text>
        ) : null}
      </View>
    );
  };

  return (
    <AppDialog
      visible={visible}
      type="confirmation"
      iconName="log-out"
      iconColor={Colors.primary}
      iconCircleBorderColor="#2A3A52"
      iconCircleBgColor="#0F1A2C"
      title="Log out of HosynQ?"
      description="You’ll need your mobile number and an OTP to log back in. Your family’s data stays safe."
      primaryButtonText={primaryText}
      primaryButtonVariant="primary"
      primaryButtonLoading={loading}
      primaryButtonAccessibilityLabel={primaryText}
      onPrimaryPress={handleConfirm}
      secondaryButtonText="Cancel"
      secondaryButtonAccessibilityLabel="Cancel"
      onSecondaryPress={onClose}
      onClose={onClose}
      closeOnBackdropPress={!loading}
    >
      {renderDevices()}
    </AppDialog>
  );
};

const styles = StyleSheet.create({
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    marginTop: -8,
    marginBottom: 20,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#3A4555',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkboxChecked: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  checkboxLocked: {
    opacity: 0.55,
  },
  optionText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Roboto-Medium',
    color: Colors.textSecondaryMuted,
  },
  loadingBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: -8,
    marginBottom: 16,
  },
  devicesBox: {
    alignSelf: 'stretch',
    marginTop: -8,
    marginBottom: 18,
  },
  sectionLabel: {
    fontSize: 11.5,
    letterSpacing: 1.1,
    fontFamily: 'Roboto-Bold',
    color: Colors.textSecondaryMuted,
    marginBottom: 8,
  },
  devicesList: {
    maxHeight: 210,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  deviceIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#2A3A52',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  deviceText: {
    flex: 1,
    minWidth: 0,
  },
  deviceName: {
    fontSize: 14,
    fontFamily: 'Roboto-Medium',
    color: Colors.white,
  },
  thisDevice: {
    fontSize: 12.5,
    fontFamily: 'Roboto-Regular',
    color: Colors.accentTealMint,
  },
  deviceSub: {
    fontSize: 12.5,
    fontFamily: 'Roboto-Regular',
    color: Colors.textSecondaryMuted,
    marginTop: 2,
  },
  selectAllRow: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    marginTop: 2,
  },
  selectAllText: {
    fontSize: 13.5,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
  onlyHereText: {
    fontSize: 13,
    fontFamily: 'Roboto-Regular',
    color: Colors.textSecondaryMuted,
    marginTop: 4,
  },
});

export default LogoutConfirmationModal;
