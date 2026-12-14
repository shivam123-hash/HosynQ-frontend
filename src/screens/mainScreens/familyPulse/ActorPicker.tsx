import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Colors, Fonts } from '../../../units';
import PulseModalContainer from './PulseModalContainer';

/** One person the owner/admin can act as: themselves (no memberId) or a dependent child. */
export interface PulseActorOption {
  key: string;
  /** Undefined = me (the normal API call); set = the child's memberId. */
  memberId?: string;
  name: string;
  initial: string;
  bgColor: string;
  textColor?: string;
  isYou?: boolean;
  statusText?: string;
  /** done: already reacted/voted · locked: can't change · muted: nothing yet */
  statusTone?: 'done' | 'muted' | 'locked';
  disabled?: boolean;
}

interface ActorPickerListProps {
  actors: PulseActorOption[];
  onSelect: (actor: PulseActorOption) => void;
}

export const ActorPickerList: React.FC<ActorPickerListProps> = ({
  actors,
  onSelect,
}) => (
  <View style={styles.list}>
    {actors.map((actor) => {
      const tone = actor.statusTone || 'muted';
      return (
        <TouchableOpacity
          key={actor.key}
          style={[styles.row, actor.disabled && styles.rowDisabled]}
          onPress={() => onSelect(actor)}
          disabled={actor.disabled}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`${actor.isYou ? 'You' : actor.name}${
            actor.statusText ? `, ${actor.statusText}` : ''
          }`}
          accessibilityState={{ disabled: Boolean(actor.disabled) }}
        >
          <View style={[styles.avatar, { backgroundColor: actor.bgColor }]}>
            <Text style={[styles.avatarText, { color: actor.textColor || Colors.white }]}>
              {actor.initial}
            </Text>
          </View>

          <View style={styles.nameCol}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>
                {actor.isYou ? 'You' : actor.name}
              </Text>
              {!actor.isYou && (
                <View style={styles.childTag}>
                  <Text style={styles.childTagText}>Child</Text>
                </View>
              )}
            </View>
            {Boolean(actor.statusText) && (
              <Text
                style={[
                  styles.status,
                  tone === 'done' && styles.statusDone,
                  tone === 'locked' && styles.statusLocked,
                ]}
                numberOfLines={1}
              >
                {actor.statusText}
              </Text>
            )}
          </View>

          <Feather
            name={actor.disabled ? 'lock' : 'chevron-right'}
            size={16}
            color={actor.disabled ? Colors.textSecondary : '#8A97AB'}
          />
        </TouchableOpacity>
      );
    })}
  </View>
);

interface ActAsSheetProps {
  visible: boolean;
  asModal?: boolean;
  title: string;
  subtitle?: string;
  actors: PulseActorOption[];
  onSelect: (actor: PulseActorOption) => void;
  onClose: () => void;
}

/** Bottom sheet: "Vote as…" — me or one of my dependent children. */
export const ActAsSheet: React.FC<ActAsSheetProps> = ({
  visible,
  asModal = false,
  title,
  subtitle,
  actors,
  onSelect,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  return (
    <PulseModalContainer
      visible={visible}
      asModal={asModal}
      variant="sheet"
      transparent
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <View
              style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 28) }]}
            >
              <View style={styles.dragHandle} />
              <Text style={styles.title}>{title}</Text>
              {Boolean(subtitle) && (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {subtitle}
                </Text>
              )}
              <ActorPickerList actors={actors} onSelect={onSelect} />
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </PulseModalContainer>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 11, 18, 0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A4556',
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: Colors.white,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13.5,
    fontFamily: Fonts.regular,
    color: '#8A97AB',
    marginBottom: 16,
  },
  list: {
    gap: 10,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#101F36',
  },
  rowDisabled: {
    opacity: 0.5,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontFamily: Fonts.bold,
  },
  nameCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 14.5,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    flexShrink: 1,
  },
  childTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(240, 145, 58, 0.14)',
  },
  childTagText: {
    fontSize: 10.5,
    fontFamily: Fonts.semiBold,
    color: Colors.primary,
  },
  status: {
    marginTop: 2,
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: '#8A97AB',
  },
  statusDone: {
    color: '#4CC38A',
  },
  statusLocked: {
    color: Colors.textSecondary,
  },
});

export default ActAsSheet;
