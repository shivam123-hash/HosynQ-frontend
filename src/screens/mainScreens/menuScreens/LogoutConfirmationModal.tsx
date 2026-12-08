import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import AppDialog from '../../../components/AppDialog';
import Colors from '../../../units/Colors';

export interface LogoutOptions {
  /** true → sign out of every device (POST auth/logout-all), false → only this device */
  allDevices: boolean;
}

export interface LogoutConfirmationModalProps {
  visible: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirmLogout: (options: LogoutOptions) => void;
}

export const LogoutConfirmationModal: React.FC<LogoutConfirmationModalProps> = ({
  visible,
  loading = false,
  onClose,
  onConfirmLogout,
}) => {
  const [allDevices, setAllDevices] = useState(false);

  // Always reopen with the safer default (this device only)
  useEffect(() => {
    if (visible) {
      setAllDevices(false);
    }
  }, [visible]);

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
      primaryButtonText={allDevices ? 'Log out everywhere' : 'Log out'}
      primaryButtonVariant="primary"
      primaryButtonLoading={loading}
      primaryButtonAccessibilityLabel={allDevices ? 'Log out of all devices' : 'Log out'}
      onPrimaryPress={() => onConfirmLogout({ allDevices })}
      secondaryButtonText="Cancel"
      secondaryButtonAccessibilityLabel="Cancel"
      onSecondaryPress={onClose}
      onClose={onClose}
      closeOnBackdropPress={!loading}
    >
      <TouchableOpacity
        style={styles.optionRow}
        onPress={() => setAllDevices((prev) => !prev)}
        activeOpacity={0.7}
        disabled={loading}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: allDevices }}
        accessibilityLabel="Also log out of all my other devices"
      >
        <View style={[styles.checkbox, allDevices && styles.checkboxChecked]}>
          {allDevices && <Feather name="check" size={14} color={Colors.white} />}
        </View>
        <Text style={styles.optionText}>Also log out of all my other devices</Text>
      </TouchableOpacity>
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
  optionText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Roboto-Medium',
    color: Colors.textSecondaryMuted,
  },
});

export default LogoutConfirmationModal;
