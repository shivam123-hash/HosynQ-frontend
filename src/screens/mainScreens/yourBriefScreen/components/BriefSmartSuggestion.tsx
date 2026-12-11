import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Colors from '../../../../units/Colors';
import { BriefSuggestion } from '../types';

export interface BriefSmartSuggestionProps {
  sectionTitle: string;
  suggestion: BriefSuggestion;
}

/**
 * "Suggested today / this week / this month": the suggestion text from GET /home/brief.
 * Read-only: the Confirm / Edit / Ignore buttons were dummies and are removed.
 */
const BriefSmartSuggestion: React.FC<BriefSmartSuggestionProps> = ({
  sectionTitle,
  suggestion,
}) => {
  if (!suggestion || (!suggestion.text && !(suggestion as any).description)) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>{sectionTitle}</Text>

      <View style={styles.card}>
        <View style={styles.textRow}>
          <Text style={styles.sparkleIcon}>✧</Text>
          <Text style={styles.suggestionText}>
            {suggestion.text || (suggestion as any).description}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 19,
    lineHeight: 24,
    fontFamily: 'Roboto-Bold',
    color: '#B6B8B8',
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#0B1A2F',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2A3E5E',
    padding: 16,
  },
  textRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  sparkleIcon: {
    fontSize: 18,
    lineHeight: 22,
    color: Colors.primary, // #F0913A
    marginTop: 1,
  },
  suggestionText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.15,
    color: '#E6EBF2',
    fontFamily: 'Roboto-Regular',
  },
});

export default memo(BriefSmartSuggestion);
