import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import MaterialIcons from '@react-native-vector-icons/material-icons';
import { Colors, Fonts } from '../../../units';
import { getReactionMeta } from './pulseApiHelpers';

type ReactionsSummary = {
  total?: number;
  counts?: Array<{ reaction: string; count: number }>;
  mine?: string | null;
} | null;

interface ReactionSummaryPillProps {
  reactions?: ReactionsSummary;
  onPress: () => void;
  accessibilityLabel?: string;
  /** How many different reaction icons to show before the count. */
  maxIcons?: number;
}

/**
 * Shows the reactions actually given (e.g. thumbs-up for "Well done"),
 * most used first, then the total. Highlighted in my reaction's colour.
 */
export const ReactionSummaryPill: React.FC<ReactionSummaryPillProps> = ({
  reactions,
  onPress,
  accessibilityLabel,
  maxIcons = 3,
}) => {
  const counts = (reactions?.counts || [])
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
  const total =
    reactions?.total ?? counts.reduce((sum, c) => sum + c.count, 0);
  const mineMeta = reactions?.mine ? getReactionMeta(reactions.mine) : null;
  const shown = counts.slice(0, maxIcons);

  return (
    <TouchableOpacity
      style={[
        styles.pill,
        mineMeta && { borderColor: mineMeta.color, backgroundColor: mineMeta.tintBg },
      ]}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {total > 0 && shown.length > 0 ? (
        <>
          <View style={styles.icons}>
            {shown.map((c) => {
              const meta = getReactionMeta(c.reaction);
              return meta.iconType === 'material' ? (
                <MaterialIcons
                  key={c.reaction}
                  name={meta.iconName as any}
                  size={13}
                  color={meta.color}
                />
              ) : (
                <Feather
                  key={c.reaction}
                  name={meta.iconName as any}
                  size={12}
                  color={meta.color}
                />
              );
            })}
          </View>
          <Text style={[styles.count, mineMeta && { color: mineMeta.color }]}>
            {total}
          </Text>
        </>
      ) : (
        <>
          <Feather name="plus" size={12} color={Colors.primary} />
          <Text style={styles.react}>React</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#243A5E',
  },
  icons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  count: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: Colors.textSecondary,
  },
  react: {
    fontSize: 12,
    fontFamily: Fonts.semiBold,
    color: Colors.primary,
  },
});

export default ReactionSummaryPill;
