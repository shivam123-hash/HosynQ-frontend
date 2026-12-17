import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../../../units/Colors';
import { Fonts } from '../../../units';
import { AppConfirmationModal } from '../../../components';
import { appAlert } from '../../../components/AppAlert';
import { PersonalInfoHeader } from '../components';
import { formatDisplayDate, isValidUuid } from './vaccinationPayloadUtils';
import lifeProfileServices from '../../../services/lifeProfileServices';
import pulseServices from '../../../services/pulseServices';
import { useAppDispatch, fetchLifeProfileSectionThunk } from '../../../redux';

/** One milestone as the Life Profile's vaccination → milestones tab returns it. */
export interface LifeMilestoneEntry {
  id?: string;
  title?: string;
  type?: string | null;
  achievedOn?: string | null;
  sharedToPulse?: boolean | null;
  /** Sent by the Life Profile API only if the backend adds it; otherwise read from Pulse. */
  photos?: string[] | null;
}

/** Photos and "added by" live on the Pulse view of a milestone (GET pulse/milestones). */
export interface MilestonePulseExtras {
  photos: string[];
  addedByName?: string;
}

const MAX_PAGES = 5;

/**
 * Finds this milestone in the member's Pulse milestones (newest first, 100 a page) to read its
 * photos. A milestone not shared to Pulse is not in that list, so it comes back null.
 */
export const fetchMilestonePulseExtras = async (
  memberId: string | undefined,
  milestoneId: string,
): Promise<MilestonePulseExtras | null> => {
  let before: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await pulseServices.listMilestones({
      ...(memberId ? { memberId } : {}),
      limit: 100,
      ...(before ? { before } : {}),
    });
    const found = (res?.milestones || []).find((m) => m.id === milestoneId);
    if (found) {
      return {
        photos: Array.isArray(found.photos) ? found.photos.filter(Boolean) : [],
        addedByName: found.addedBy?.fullName?.trim() || undefined,
      };
    }
    if (!res?.nextCursor) break;
    before = res.nextCursor;
  }
  return null;
};

export interface LifeMilestoneDetailScreenProps {
  memberId?: string;
  milestone?: LifeMilestoneEntry;
  onBack?: () => void;
  /** Called after the milestone is deleted (the screen should close). */
  onDeleted?: () => void;
}

const CATEGORY: Record<string, { label: string; icon: string; color: string; bg: string }> = {
  PHYSICAL: { label: 'Physical', icon: 'award', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)' },
  LEARNING: { label: 'Learning', icon: 'book', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.12)' },
  SOCIAL: { label: 'Social', icon: 'users', color: '#A78BFA', bg: 'rgba(167, 139, 250, 0.12)' },
  FIRST: { label: 'First', icon: 'star', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)' },
  OTHER: { label: 'Other', icon: 'smile', color: '#34D399', bg: 'rgba(52, 211, 153, 0.12)' },
};

export const milestoneCategory = (type?: string | null) =>
  CATEGORY[String(type || 'OTHER').toUpperCase()] || CATEGORY.OTHER;

const LifeMilestoneDetailScreen: React.FC<LifeMilestoneDetailScreenProps> = ({
  memberId,
  milestone,
  onBack,
  onDeleted,
}) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [extras, setExtras] = useState<MilestonePulseExtras | null>(
    Array.isArray(milestone?.photos) ? { photos: milestone!.photos! } : null,
  );
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);

  const milestoneId = milestone?.id;
  const shared = Boolean(milestone?.sharedToPulse);
  const hasOwnPhotos = Array.isArray(milestone?.photos);

  useEffect(() => {
    if (hasOwnPhotos || !shared || !isValidUuid(milestoneId)) return;
    let alive = true;
    setLoadingExtras(true);
    fetchMilestonePulseExtras(memberId, milestoneId as string)
      .then((found) => {
        if (alive && found) setExtras(found);
      })
      .catch(() => {
        // Photos are extra: the rest of the screen still shows.
      })
      .finally(() => {
        if (alive) setLoadingExtras(false);
      });
    return () => {
      alive = false;
    };
  }, [memberId, milestoneId, shared, hasOwnPhotos]);

  const photos = extras?.photos || [];

  const category = milestoneCategory(milestone?.type);
  const title = milestone?.title?.trim() || 'Milestone';
  const date = formatDisplayDate(milestone?.achievedOn) || '—';
  const canDelete = isValidUuid(milestone?.id);

  const handleDelete = async () => {
    if (!milestone?.id) return;
    setDeleting(true);
    try {
      await lifeProfileServices.deleteGrowthMilestone(milestone.id);
      setConfirmDelete(false);
      if (memberId) {
        dispatch(
          fetchLifeProfileSectionThunk({ memberId, section: 'vaccination', tab: 'milestones' }),
        );
      }
      onDeleted?.();
    } catch (error: any) {
      setConfirmDelete(false);
      const msg = error?.response?.data?.message || error?.message;
      appAlert(
        'Could not delete milestone',
        (Array.isArray(msg) ? msg.join(', ') : msg) || 'Please try again.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="light-content" />
      <PersonalInfoHeader title="Milestone" onBack={onBack} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card} testID="life-milestone-detail">
          <View style={[styles.iconCircle, { backgroundColor: category.bg }]}>
            <Feather name={category.icon as any} size={26} color={category.color} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <View style={[styles.categoryChip, { backgroundColor: category.bg }]}>
            <Text style={[styles.categoryText, { color: category.color }]}>{category.label}</Text>
          </View>
        </View>

        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Feather name="calendar" size={18} color={Colors.textSubtle} />
            <View style={styles.infoTextWrap}>
              <Text style={styles.infoLabel}>Milestone date</Text>
              <Text style={styles.infoValue}>{date}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Feather name="activity" size={18} color={Colors.textSubtle} />
            <View style={styles.infoTextWrap}>
              <Text style={styles.infoLabel}>Family Pulse</Text>
              <Text style={styles.infoValue}>
                {milestone?.sharedToPulse ? 'Shared in Pulse' : 'Only in Life Profile'}
              </Text>
            </View>
          </View>
          {extras?.addedByName ? (
            <>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Feather name="user" size={18} color={Colors.textSubtle} />
                <View style={styles.infoTextWrap}>
                  <Text style={styles.infoLabel}>Added by</Text>
                  <Text style={styles.infoValue}>{extras.addedByName}</Text>
                </View>
              </View>
            </>
          ) : null}
        </View>

        {loadingExtras ? (
          <ActivityIndicator style={styles.photosLoader} color={Colors.textSubtle} />
        ) : photos.length > 0 ? (
          <View testID="life-milestone-photos">
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>PHOTOS</Text>
              <Text style={styles.sectionMeta}>{photos.length}</Text>
            </View>
            <View style={styles.photosGrid}>
              {photos.map((uri, index) => (
                <TouchableOpacity
                  key={`${uri}-${index}`}
                  style={styles.photoCard}
                  onPress={() => setViewerUri(uri)}
                  activeOpacity={0.85}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Milestone photo ${index + 1}`}
                >
                  <Image source={{ uri }} style={styles.photoImage} resizeMode="cover" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {canDelete ? (
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => setConfirmDelete(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Delete milestone"
          >
            <Feather name="trash-2" size={16} color={Colors.dangerCoral} />
            <Text style={styles.deleteText}>Delete milestone</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <AppConfirmationModal
        visible={confirmDelete}
        title="Delete milestone?"
        message={`"${title}" will be removed from the Life Profile${
          milestone?.sharedToPulse ? ' and Family Pulse' : ''
        }.`}
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive
        loading={deleting}
        iconName="trash-2"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />

      <Modal
        visible={Boolean(viewerUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerUri(null)}
      >
        <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <TouchableOpacity
            style={styles.viewerClose}
            onPress={() => setViewerUri(null)}
            accessibilityRole="button"
            accessibilityLabel="Close photo"
          >
            <Feather name="x" size={24} color={Colors.white} />
          </TouchableOpacity>
          {viewerUri ? (
            <Image source={{ uri: viewerUri }} style={styles.viewerImage} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

export default LifeMilestoneDetailScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
  card: {
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(143, 160, 181, 0.14)',
    paddingVertical: 24,
    paddingHorizontal: 20,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    color: Colors.white,
    fontSize: 20,
    fontFamily: Fonts.bold,
    textAlign: 'center',
  },
  categoryChip: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  categoryText: { fontSize: 13, fontFamily: Fonts.semiBold },
  infoCard: {
    marginTop: 16,
    backgroundColor: Colors.cardBackground,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(143, 160, 181, 0.14)',
    paddingHorizontal: 16,
  },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  infoTextWrap: { marginLeft: 12, flex: 1 },
  infoLabel: { color: Colors.textSubtle, fontSize: 12, fontFamily: Fonts.medium },
  infoValue: { color: Colors.white, fontSize: 15, fontFamily: Fonts.semiBold, marginTop: 2 },
  divider: { height: 1, backgroundColor: 'rgba(143, 160, 181, 0.12)' },
  photosLoader: { marginTop: 24 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 12,
  },
  sectionTitle: {
    color: Colors.textSubtle,
    fontSize: 12,
    fontFamily: Fonts.semiBold,
    letterSpacing: 1,
  },
  sectionMeta: { color: Colors.textSubtle, fontSize: 12, fontFamily: Fonts.medium },
  photosGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  photoCard: {
    width: 104,
    height: 104,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: 'rgba(143, 160, 181, 0.14)',
  },
  photoImage: { width: '100%', height: '100%' },
  viewer: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.95)' },
  viewerClose: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    margin: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerImage: { flex: 1, width: '100%' },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(239, 112, 104, 0.45)',
  },
  deleteText: {
    color: Colors.dangerCoral,
    fontSize: 15,
    fontFamily: Fonts.semiBold,
    marginLeft: 8,
  },
});
