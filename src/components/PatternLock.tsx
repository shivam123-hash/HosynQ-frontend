import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Colors from '../units/Colors';

/**
 * 3×3 pattern grid. The user drags a finger across the dots; on release
 * `onComplete` gets the joined dots as indexes 0–8 (row by row).
 *
 * The drawn pattern stays on screen (coloured by `status`) until the parent
 * changes `resetKey`, so the parent can show "wrong" / "saved" feedback first.
 */

export type PatternStatus = 'idle' | 'error' | 'success';

export interface PatternLockProps {
  onComplete: (pattern: number[]) => void;
  status?: PatternStatus;
  /** Change it to clear the grid for a new try. */
  resetKey?: number | string;
  disabled?: boolean;
  /** Width and height of the grid. */
  size?: number;
  testID?: string;
}

const GRID = 3;
const STATUS_COLORS: Record<PatternStatus, string> = {
  idle: Colors.primary,
  error: '#EF4444',
  success: '#22C55E',
};

type Point = { x: number; y: number };

/** Dot that lies exactly between two dots (e.g. 0 → 2 passes 1), or null. */
const middleDot = (a: number, b: number): number | null => {
  const ra = Math.floor(a / GRID);
  const ca = a % GRID;
  const rb = Math.floor(b / GRID);
  const cb = b % GRID;
  if ((ra + rb) % 2 !== 0 || (ca + cb) % 2 !== 0) {
    return null;
  }
  return ((ra + rb) / 2) * GRID + (ca + cb) / 2;
};

const PatternLock: React.FC<PatternLockProps> = ({
  onComplete,
  status = 'idle',
  resetKey,
  disabled = false,
  size = 264,
  testID,
}) => {
  const cell = size / GRID;
  const hitRadius = cell * 0.36;

  const centers = useMemo<Point[]>(
    () =>
      Array.from({ length: GRID * GRID }, (_, i) => ({
        x: (i % GRID) * cell + cell / 2,
        y: Math.floor(i / GRID) * cell + cell / 2,
      })),
    [cell],
  );

  const [selected, setSelected] = useState<number[]>([]);
  const [finger, setFinger] = useState<Point | null>(null);
  const selectedRef = useRef<number[]>([]);
  const startRef = useRef<Point>({ x: 0, y: 0 });
  // Latest props for the PanResponder, which is created once.
  const latest = useRef({ onComplete, disabled, centers, hitRadius });
  latest.current = { onComplete, disabled, centers, hitRadius };

  useEffect(() => {
    selectedRef.current = [];
    setSelected([]);
    setFinger(null);
  }, [resetKey]);

  const panResponder = useMemo(() => {
    const addDotAt = (p: Point) => {
      const { centers: cs, hitRadius: r } = latest.current;
      const hit = cs.findIndex(
        (c) => (c.x - p.x) ** 2 + (c.y - p.y) ** 2 <= r * r,
      );
      if (hit === -1 || selectedRef.current.includes(hit)) {
        return;
      }
      const next = [...selectedRef.current];
      const last = next[next.length - 1];
      if (last !== undefined) {
        const mid = middleDot(last, hit);
        if (mid !== null && !next.includes(mid)) {
          next.push(mid);
        }
      }
      next.push(hit);
      selectedRef.current = next;
      setSelected(next);
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => !latest.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const p = { x: evt.nativeEvent.locationX, y: evt.nativeEvent.locationY };
        startRef.current = p;
        selectedRef.current = [];
        setSelected([]);
        setFinger(p);
        addDotAt(p);
      },
      onPanResponderMove: (_evt, gesture) => {
        const p = {
          x: startRef.current.x + gesture.dx,
          y: startRef.current.y + gesture.dy,
        };
        setFinger(p);
        addDotAt(p);
      },
      onPanResponderRelease: () => {
        setFinger(null);
        if (selectedRef.current.length > 0) {
          latest.current.onComplete([...selectedRef.current]);
        }
      },
      onPanResponderTerminate: () => {
        setFinger(null);
      },
    });
  }, []);

  const color = STATUS_COLORS[status];
  const segments: [Point, Point][] = [];
  for (let i = 1; i < selected.length; i++) {
    segments.push([centers[selected[i - 1]], centers[selected[i]]]);
  }
  if (finger && selected.length > 0) {
    segments.push([centers[selected[selected.length - 1]], finger]);
  }

  return (
    <View
      testID={testID}
      style={[styles.container, { width: size, height: size }]}
      accessibilityLabel="Pattern grid"
      {...panResponder.panHandlers}
    >
      {/* Children ignore touches so locationX/Y are always relative to the grid. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {segments.map(([a, b], i) => {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          return (
            <View
              key={`seg-${i}`}
              style={[
                styles.line,
                {
                  width: length,
                  left: (a.x + b.x) / 2 - length / 2,
                  top: (a.y + b.y) / 2 - LINE_WIDTH / 2,
                  backgroundColor: color,
                  transform: [{ rotate: `${angle}rad` }],
                },
              ]}
            />
          );
        })}

        {centers.map((c, i) => {
          const isOn = selected.includes(i);
          return (
            <View
              key={`dot-${i}`}
              style={[
                styles.ring,
                {
                  left: c.x - RING_SIZE / 2,
                  top: c.y - RING_SIZE / 2,
                  borderColor: isOn ? color : 'transparent',
                  backgroundColor: isOn ? `${color}22` : 'transparent',
                },
              ]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: isOn ? color : '#4B5B72' },
                ]}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
};

const RING_SIZE = 46;
const DOT_SIZE = 14;
const LINE_WIDTH = 3;

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
  },
  line: {
    position: 'absolute',
    height: LINE_WIDTH,
    borderRadius: LINE_WIDTH / 2,
  },
  ring: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
});

export default PatternLock;
