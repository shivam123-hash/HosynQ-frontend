import React, { memo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { RFValue } from 'react-native-responsive-fontsize';
import { BriefTimeframe } from '../types';

export interface BriefCardProps {
  initialTimeframe?: BriefTimeframe;
  todayBriefText?: string;
  taskCount?: number;
  eventCount?: number;
  onReadFullBrief?: () => void;
  onTimeframeChange?: (timeframe: BriefTimeframe) => void;
}

const DEFAULT_BRIEF_TEXT =
  'Aarav’s PTM is at 3:00 PM and Rohan is picking him up. The electricity bill of ₹2,840 is due tomorrow, and Dadi’s BP tablets run out on Sunday.';

const BriefCard: React.FC<BriefCardProps> = ({
  initialTimeframe = 'today',
  todayBriefText = DEFAULT_BRIEF_TEXT,
  taskCount = 7,
  eventCount = 3,
  onReadFullBrief,
  onTimeframeChange,
}) => {
  const [selectedTimeframe, setSelectedTimeframe] = useState<BriefTimeframe>(initialTimeframe);

  const handleSelect = (timeframe: BriefTimeframe) => {
    setSelectedTimeframe(timeframe);
    onTimeframeChange?.(timeframe);
  };

  const renderHighlightedContent = (text: string) => {
    const highlightRegex = /(3:00 PM|₹2,840|\b\d{1,2}:\d{2}\s?(?:AM|PM)\b|₹[\d,]+)/g;
    const parts = text.split(highlightRegex);

    if (parts.length === 1) {
      return (
        <View style={styles.briefContentContainer}>
          <Text
            style={styles.briefContent}
            numberOfLines={3}
            ellipsizeMode="tail"
          >
            {text}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.briefContentContainer}>
        <Text
          style={styles.briefContent}
          numberOfLines={3}
          ellipsizeMode="tail"
        >
          {parts.map((part, index) => {
            if (part.match(highlightRegex)) {
              return (
                <Text key={index} style={styles.boldHighlight}>
                  {part}
                </Text>
              );
            }
            return <Text key={index}>{part}</Text>;
          })}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.card}>
      {/* Top Header & Timeframe Chips */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTag}>YOUR BRIEF</Text>

        <View style={styles.periodRow}>
          {(['today', 'week', 'month'] as BriefTimeframe[]).map((tab) => {
            const isActive = selectedTimeframe === tab;
            const label = tab.charAt(0).toUpperCase() + tab.slice(1);
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => handleSelect(tab)}
                activeOpacity={0.7}
                style={[
                  styles.chip,
                  isActive ? styles.activeChip : styles.inactiveChip,
                ]}
              >
                <Text
                  style={[
                    styles.chipLabel,
                    isActive ? styles.activeChipLabel : styles.inactiveChipLabel,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Brief Summary Content */}
      {renderHighlightedContent(todayBriefText)}

      {/* Explicit Divider Rule */}
      <View style={styles.divider} />

      {/* Footer Meta & Action */}
      <View style={styles.footerRow}>
        <Text style={styles.metaText} numberOfLines={1}>
          From {taskCount} tasks and {eventCount} events
        </Text>

        <TouchableOpacity
          onPress={onReadFullBrief}
          activeOpacity={0.7}
          style={styles.readBriefBtn}
        >
          <Text style={styles.readBriefText}>Read full brief</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default memo(BriefCard);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    marginHorizontal: 16,
    marginBottom: 24,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTag: {
    fontSize: RFValue(11),
    lineHeight: RFValue(15),
    fontFamily: 'Roboto-Bold',
    color: '#F0913A',
    letterSpacing: 0.8,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeChip: {
    backgroundColor: '#F0913A',
    borderWidth: 1,
    borderColor: '#F0913A',
  },
  inactiveChip: {
    backgroundColor: 'transparent',
    borderWidth: 0.5,
    borderColor: '#3A4556',
  },
  chipLabel: {
    fontFamily: 'Roboto',
    fontSize: RFValue(11),
    lineHeight: RFValue(15),
  },
  activeChipLabel: {
    color: '#0B1A2F',
    fontFamily: 'Roboto-SemiBold',
  },
  inactiveChipLabel: {
    color: '#C9D1DC',
    fontFamily: 'Roboto-Regular',
  },
  briefContentContainer: {
    height: RFValue(68),
    justifyContent: 'flex-start',
  },
  briefContent: {
    fontSize: RFValue(13.5),
    lineHeight: RFValue(22),
    fontFamily: 'Roboto-Regular',
    letterSpacing: 0.2,
    color: '#E6EBF2',
  },
  boldHighlight: {
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginTop: 16,
    marginBottom: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaText: {
    flex: 1,
    fontSize: RFValue(11.5),
    lineHeight: RFValue(16),
    fontFamily: 'Roboto-Regular',
    color: '#8A97AB',
  },
  readBriefBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(240, 144, 52, 0.16)',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readBriefText: {
    fontSize: RFValue(11),
    lineHeight: RFValue(15),
    fontFamily: 'Roboto-Medium',
    color: '#F0913A',
  },
});
