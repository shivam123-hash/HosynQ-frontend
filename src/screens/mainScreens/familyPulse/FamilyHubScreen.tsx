import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import Colors from '../../../units/Colors';
import { FamilyHubModal } from './FamilyHubModal';
import { CompassModal } from '../compassScreen';

export type FamilyHubScreenProps = NativeStackScreenProps<RootStackParamList, 'FamilyHub'>;

/**
 * Family Hub as a root stack screen. Because Members and the Life Profile
 * screens live on the same stack, Hub → Members → child's profile are plain
 * pushes (no native Modal has to close first, so nothing flickers in between),
 * and Back walks the same path in reverse.
 */
export const FamilyHubScreen: React.FC<FamilyHubScreenProps> = ({ navigation }) => {
  const [compassVisible, setCompassVisible] = useState(false);

  const goBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Home');
    }
  };

  return (
    <View style={styles.container}>
      <FamilyHubModal
        visible
        isScreen
        onClose={goBack}
        onOpenMembers={() => navigation.navigate('Members')}
        onOpenChat={() => navigation.navigate('Home', { initialTab: 'chat' })}
        onInviteMember={() => navigation.navigate('InviteAdult')}
        // Compass opens over the hub (no screen has to close first).
        onOpenCompass={() => setCompassVisible(true)}
      />
      <CompassModal
        visible={compassVisible}
        initialScreen="compass"
        onClose={() => setCompassVisible(false)}
      />
    </View>
  );
};

export default FamilyHubScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
