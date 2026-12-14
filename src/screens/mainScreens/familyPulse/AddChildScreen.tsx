import React from 'react';
import { AddChildModal, AddedChild } from './AddChildModal';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';

export type AddChildScreenProps = Partial<
  NativeStackScreenProps<RootStackParamList, 'AddChild'>
> & {
  onBack?: () => void;
  /** Called after the child is created (POST /family/members) and the photo step ends. */
  onChildAdded?: (child: AddedChild) => void;
};

export const AddChildScreen: React.FC<AddChildScreenProps> = ({
  navigation,
  onBack,
  onChildAdded,
}) => {
  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (navigation && typeof navigation.canGoBack === 'function' && navigation.canGoBack()) {
      navigation.goBack();
    } else if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate('Members');
    }
  };

  return (
    <AddChildModal
      visible={true}
      isScreen={true}
      onClose={handleBack}
      onChildAdded={onChildAdded}
    />
  );
};

export default AddChildScreen;
