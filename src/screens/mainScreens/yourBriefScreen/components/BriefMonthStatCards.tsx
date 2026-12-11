import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MonthStatItem } from '../types';

export interface BriefMonthStatCardsProps {
  stats: MonthStatItem[];
}

const BriefMonthStatCards: React.FC<BriefMonthStatCardsProps> = ({ stats }) => {
  return (
    <View style={styles.container}>
      {stats.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>No monthly statistics available yet.</Text>
        </View>
      ) : (
        <View style={styles.row}>
        {stats.map((stat) => {
          const isPositive = stat.badgeType === 'positive';
          return (
            <View key={stat.id} style={styles.card}>
              {/* Stat Big Number: shrinks instead of clipping on narrow phones */}
              <Text
                style={styles.valueText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
                maxFontSizeMultiplier={1.2}
              >
                {stat.value}
              </Text>

              {/* Stat Label: may wrap to two lines ("Due this month") */}
              <Text
                style={styles.labelText}
                numberOfLines={2}
                textBreakStrategy="simple"
                maxFontSizeMultiplier={1.2}
              >
                {stat.label}
              </Text>

              {/* Subtitle / Comparison */}
              {stat.badgeText ? (
                <Text
                  style={[
                    styles.metaText,
                    isPositive ? styles.positiveText : styles.neutralText,
                  ]}
                  numberOfLines={2}
                  textBreakStrategy="simple"
                  maxFontSizeMultiplier={1.2}
                >
                  {stat.badgeText}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    marginTop: 24,
  },
  row: {
    flexDirection: 'row',
    // Cards stretch to the tallest one, so all three stay the same height.
    alignItems: 'stretch',
    gap: 8,
  },
  card: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#2A3E5E',
    paddingVertical: 12,
    paddingHorizontal: 10,
    // No fixed height: wrapped labels grow the card instead of being cut off.
    minHeight: 104,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  valueText: {
    alignSelf: 'stretch',
    fontSize: 26,
    lineHeight: 32,
    fontFamily: 'Roboto-Bold',
    color: '#B6B8B8',
    includeFontPadding: false,
  },
  labelText: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: 'Roboto-Medium',
    color: '#B6B8B8',
    includeFontPadding: false,
  },
  metaText: {
    marginTop: 6,
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: 'Roboto-Regular',
    includeFontPadding: false,
  },
  positiveText: {
    color: '#6FD9A6',
  },
  neutralText: {
    color: '#8A97AB',
  },
  emptyContainer: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Roboto-Regular',
    color: '#8A97AB',
  },
});

export default memo(BriefMonthStatCards);

