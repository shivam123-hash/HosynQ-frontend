import React from 'react';
import AppDialog from '../../../components/AppDialog';
import Colors from '../../../units/Colors';

export interface SignOutDeviceModalProps {
  visible: boolean;
  deviceName?: string;
  loading?: boolean;
  onClose: () => void;
  onConfirmSignOut: () => void;
}

export const SignOutDeviceModal: React.FC<SignOutDeviceModalProps> = ({
  visible,
  deviceName = 'this device',
  loading = false,
  onClose,
  onConfirmSignOut,
}) => {
  return (
    <AppDialog
      visible={visible}
      type="danger"
      iconName="log-out"
      iconColor={Colors.dangerCoral}
      iconCircleBorderColor="#334155"
      iconCircleBgColor="#1E293B"
      title={`Sign out of ${deviceName}?`}
      description="Anyone using that device will need your mobile number and an OTP to sign back in."
      primaryButtonText="Sign out"
      primaryButtonVariant="danger"
      primaryButtonLoading={loading}
      primaryButtonAccessibilityLabel={`Confirm sign out of ${deviceName}`}
      onPrimaryPress={onConfirmSignOut}
      secondaryButtonText="Cancel"
      secondaryButtonColor={Colors.primary}
      secondaryButtonAccessibilityLabel="Cancel"
      onSecondaryPress={onClose}
      onClose={onClose}
      closeOnBackdropPress={!loading}
    />
  );
};

export default SignOutDeviceModal;
