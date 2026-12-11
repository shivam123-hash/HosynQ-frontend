import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { VISIBILITY_OPTIONS, type Visibility } from '../../../components/VisibilityDropdown';

/** "Who can see this" on a document's details, as chosen when it was saved. */
const DocumentVisibilityRow: React.FC<{ visibility?: Visibility }> = ({ visibility }) => {
  const option = VISIBILITY_OPTIONS.find((o) => o.value === visibility);
  if (!option) return null;
  return (
    <View style={styles.card}>
      <View style={styles.iconBox}>
        <Feather name="users" size={18} color="#5B9BF1" />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title}>Who can see this</Text>
        <Text style={styles.value}>{option.label}</Text>
        <Text style={styles.hint}>{option.description}</Text>
      </View>
    </View>
  );
};

export default DocumentVisibilityRow;

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1D30',
    borderWidth: 1,
    borderColor: '#1E324A',
    borderRadius: 18,
    padding: 16,
    marginTop: 16,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#5B9BF1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  textCol: { flex: 1 },
  title: { fontSize: 15, fontFamily: 'Roboto-Medium', color: '#FFFFFF' },
  value: { fontSize: 14, fontFamily: 'Roboto-Regular', color: '#F0913A', marginTop: 2 },
  hint: { fontSize: 12.5, fontFamily: 'Roboto-Regular', color: '#8E9BAE', marginTop: 2 },
});
