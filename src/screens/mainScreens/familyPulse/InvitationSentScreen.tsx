import React from 'react';
import { InvitationSentModal } from './InvitationSentModal';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';

export type InvitationSentScreenProps = Partial<
  NativeStackScreenProps<RootStackParamList, 'InvitationSent'>
> & {
  onBack?: () => void;
};

export const InvitationSentScreen: React.FC<InvitationSentScreenProps> = ({
  navigation,
  route,
  onBack,
}) => {
  const params = route?.params;
  const contact = params?.contact?.trim() || '';
  const displayContact =
    params?.method === 'mobile' && contact && !contact.startsWith('+')
      ? `+91 ${contact}`
      : contact;
  // Name is optional on the invite form; fall back to the email/phone.
  const inviteeName = params?.name?.trim() || displayContact || 'your invitee';
  const initial = (inviteeName.charAt(0) || '?').toUpperCase();

  const handleDone = () => {
    if (onBack) {
      onBack();
    } else if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate('Members');
    }
  };

  const handleInviteAnother = () => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate('InviteAdult');
    }
  };

  return (
    <InvitationSentModal
      visible={true}
      isScreen={true}
      onClose={handleDone}
      onInviteAnother={handleInviteAnother}
      inviteeName={inviteeName}
      inviteeContact={displayContact}
      contactMethod={params?.method}
      role={params?.role === 'Admin' ? 'Admin' : 'Adult'}
      initial={initial}
    />
  );
};

export default InvitationSentScreen;
