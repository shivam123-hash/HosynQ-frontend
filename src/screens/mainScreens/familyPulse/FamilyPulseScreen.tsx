import React from 'react';
import { View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import Colors from '../../../units/Colors';
import { FamilyPulseModal } from './FamilyPulseModal';

export type FamilyPulseScreenProps = NativeStackScreenProps<RootStackParamList, 'FamilyPulse'>;

/**
 * Family Pulse as a root stack screen, so a notification can open it from
 * anywhere (and go straight to a poll, the milestones or the appreciations).
 * Back returns to wherever the user came from.
 */
export const FamilyPulseScreen: React.FC<FamilyPulseScreenProps> = ({ navigation, route }) => {
  const params = route.params;

  const goBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Home');
    }
  };

  return (
    <View style={styles.container}>
      <FamilyPulseModal
        visible
        asModal={false}
        onClose={goBack}
        initialView={params?.view}
        initialPollId={params?.pollId}
        initialMilestoneId={params?.milestoneId}
        launchId={params?.launchId}
      />
    </View>
  );
};

export default FamilyPulseScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
