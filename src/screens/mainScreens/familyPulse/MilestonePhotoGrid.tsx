import React from 'react';
import { Image, StyleSheet, Text, View, ViewStyle, StyleProp } from 'react-native';
import Colors from '../../../units/Colors';
import { Fonts } from '../../../units';

interface MilestonePhotoGridProps {
  photos: string[];
  /** Total height of the grid. */
  height?: number;
  style?: StyleProp<ViewStyle>;
}

const GAP = 4;

/**
 * A milestone card's photos, all of them at a glance:
 * 1 → one photo; 2 → side by side; 3 → one large on the left, two stacked on the right;
 * 4+ → a 2×2 grid, with "+N" on the last when there are more than four.
 */
export const MilestonePhotoGrid: React.FC<MilestonePhotoGridProps> = ({
  photos,
  height = 156,
  style,
}) => {
  const list = photos.filter(Boolean);
  if (list.length === 0) return null;

  if (list.length === 1) {
    return (
      <View style={[styles.frame, { height }, style]}>
        <Image source={{ uri: list[0] }} style={styles.fill} resizeMode="cover" />
      </View>
    );
  }

  if (list.length === 2) {
    return (
      <View style={[styles.frame, styles.row, { height }, style]}>
        {list.map((uri) => (
          <Image key={uri} source={{ uri }} style={styles.cell} resizeMode="cover" />
        ))}
      </View>
    );
  }

  if (list.length >= 4) {
    const extra = list.length - 4;
    const tile = (uri: string, last: boolean) => (
      <View key={uri} style={styles.cell}>
        <Image source={{ uri }} style={styles.fill} resizeMode="cover" />
        {last && extra > 0 && (
          <View style={styles.moreOverlay}>
            <Text style={styles.moreText}>+{extra}</Text>
          </View>
        )}
      </View>
    );
    return (
      <View style={[styles.frame, styles.column, { height }, style]}>
        <View style={[styles.row, styles.half]}>
          {tile(list[0], false)}
          {tile(list[1], false)}
        </View>
        <View style={[styles.row, styles.half]}>
          {tile(list[2], false)}
          {tile(list[3], true)}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.frame, styles.row, { height }, style]}>
      <Image source={{ uri: list[0] }} style={styles.cell} resizeMode="cover" />
      <View style={styles.column}>
        <Image source={{ uri: list[1] }} style={styles.cell} resizeMode="cover" />
        <Image source={{ uri: list[2] }} style={styles.cell} resizeMode="cover" />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#132238',
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  half: {
    flex: 1,
  },
  column: {
    flex: 1,
    gap: GAP,
  },
  cell: {
    flex: 1,
    backgroundColor: '#132238',
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  moreOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 20, 35, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: {
    fontFamily: Fonts.semiBold,
    fontSize: 18,
    color: Colors.white,
  },
});

export default MilestonePhotoGrid;
