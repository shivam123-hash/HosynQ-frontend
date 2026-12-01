import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { AppDialog } from '../../../components';
import { ConsentLedgerSkeleton } from '../../../components/SkeletonLoader';
import {
  ConsentApiItem,
  ConsentCounts,
  ConsentStatusFilter,
} from '../../../services/consentsServices';
import {
  downloadConsentLedgerPdfThunk,
  fetchConsentsThunk,
  giveConsentThunk,
  withdrawConsentThunk,
} from '../../../redux/features/consents/consentsSlice';
import { useOptionalRedux } from './profileHelpers';
import { ensureAndroidLegacyStoragePermission } from '../../../utils/permissions';

export type ConsentFilter = 'all' | 'active' | 'withdrawn';

export interface ConsentItem {
  id: string;
  title: string;
  subtitle: string;
  status: 'active' | 'withdrawn' | 'not_given';
  canWithdraw?: boolean;
  raw?: ConsentApiItem;
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const toIstDate = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (isNaN(parsed.getTime())) return null;
  return new Date(parsed.getTime() + IST_OFFSET_MS);
};

export const formatDateIST = (iso?: string | null): string => {
  const ist = toIstDate(iso);
  if (!ist) return '';
  const day = ist.getUTCDate();
  const month = MONTHS_SHORT[ist.getUTCMonth()];
  const year = ist.getUTCFullYear();
  return `${day} ${month} ${year}`;
};

export const formatDateTimeIST = (iso?: string | null): string => {
  const ist = toIstDate(iso);
  if (!ist) return '';
  const day = ist.getUTCDate();
  const month = MONTHS_SHORT[ist.getUTCMonth()];
  const year = ist.getUTCFullYear();
  let hours = ist.getUTCHours();
  const mins = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${month} ${year}, ${hours}:${mins} ${ampm}`;
};

const getFirstName = (fullName?: string | null): string => {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return 'Member';
  return trimmed.split(/\s+/)[0] || trimmed;
};

export const mapConsentApiToItem = (
  api: ConsentApiItem,
  index = 0
): ConsentItem => {
  const memberFirstName = api.member?.fullName
    ? getFirstName(api.member.fullName)
    : null;

  let title = 'Consent';
  switch (api.kind) {
    case 'TERMS':
      title = `Terms and Privacy Notice${api.version ? ` v${api.version}` : ''}`;
      break;
    case 'LOCATION':
      title = memberFirstName
        ? `${memberFirstName}’s location sharing`
        : 'Location sharing';
      break;
    case 'HEALTH_AND_ID':
      title = `${memberFirstName || 'Member'}’s health and ID details`;
      break;
    case 'DOCUMENT_READING':
      title = 'HosynQ reads your documents';
      break;
    case 'MARKETING':
      title = 'Offers and updates';
      break;
  }

  const normalizedStatus = String(api.status || '').toUpperCase();
  const isWithdrawn = normalizedStatus === 'WITHDRAWN';
  const isNotGiven =
    normalizedStatus === 'NOT_GIVEN' ||
    normalizedStatus === 'NOTGIVEN' ||
    (!isWithdrawn && !api.givenAt && !api.id);

  let subtitle = '';
  if (isNotGiven) {
    subtitle = 'Not given yet';
  } else if (isWithdrawn) {
    const dateText = formatDateIST(api.withdrawnAt);
    subtitle = dateText ? `Withdrawn ${dateText}` : 'Withdrawn';
  } else if (api.kind === 'TERMS') {
    const dt = formatDateTimeIST(api.givenAt);
    subtitle = dt ? `Accepted ${dt}` : 'Accepted';
  } else if (api.asGuardian) {
    const dateText = formatDateIST(api.givenAt);
    subtitle = dateText ? `Given as parent · ${dateText}` : 'Given as parent';
  } else {
    const dateText = formatDateIST(api.givenAt);
    subtitle = dateText ? `Given ${dateText}` : 'Given';
  }

  const showWithdrawButton =
    !isWithdrawn && !isNotGiven && Boolean(api.canWithdraw);
  const resolvedId = api.id
    ? String(api.id)
    : `${api.kind || 'CONSENT'}-${api.member?.memberId || 'self'}-${api.status || 'UNKNOWN'}-${index}`;

  return {
    id: resolvedId,
    title,
    subtitle,
    status: isNotGiven ? 'not_given' : isWithdrawn ? 'withdrawn' : 'active',
    canWithdraw: showWithdrawButton,
    raw: api,
  };
};

const INITIAL_CONSENTS: ConsentItem[] = [
  {
    id: '1',
    title: 'Terms and Privacy Notice v1.2',
    subtitle: 'Accepted 30 Oct 2026, 9:14 AM',
    status: 'active',
    canWithdraw: false,
  },
  {
    id: '2',
    title: 'Location sharing',
    subtitle: 'Given 12 Oct 2026',
    status: 'active',
    canWithdraw: true,
  },
  {
    id: '3',
    title: 'Aarav’s health and ID details',
    subtitle: 'Given as his parent · 28 Oct 2026',
    status: 'active',
    canWithdraw: true,
  },
  {
    id: '4',
    title: 'HosynQ reads your documents',
    subtitle: 'Given 12 Oct 2026',
    status: 'active',
    canWithdraw: true,
  },
  {
    id: '5',
    title: 'Offers and updates',
    subtitle: 'Withdrawn 20 Oct 2026',
    status: 'withdrawn',
    canWithdraw: false,
  },
];

const FILTER_TO_STATUS: Record<ConsentFilter, ConsentStatusFilter> = {
  all: 'ALL',
  active: 'ACTIVE',
  withdrawn: 'WITHDRAWN',
};

export interface ConsentLedgerScreenProps {
  onBack?: () => void;
  onWithdrawConsent?: (consent: ConsentItem) => void;
  onDownloadLedger?: () => void;
}

export const ConsentLedgerScreen: React.FC<ConsentLedgerScreenProps> = ({
  onBack,
  onWithdrawConsent,
  onDownloadLedger,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const consentsState = (reduxState as any)?.consents;
  const apiConsents: ConsentApiItem[] = consentsState?.consents ?? [];
  const counts: ConsentCounts | undefined = consentsState?.counts;
  const hasLoaded: boolean = consentsState?.hasLoaded ?? false;
  const loading: boolean = consentsState?.loading ?? false;
  const submittingId: string | null = consentsState?.submittingId ?? null;
  const downloadingPdf: boolean = consentsState?.downloadingPdf ?? false;

  const [filter, setFilter] = useState<ConsentFilter>('all');
  const [standaloneConsents, setStandaloneConsents] =
    useState<ConsentItem[]>(INITIAL_CONSENTS);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    mode: 'withdraw' | 'activate';
    item: ConsentItem;
  } | null>(null);
  const [feedbackDialog, setFeedbackDialog] = useState<{
    visible: boolean;
    type: 'success' | 'info' | 'warning';
    title: string;
    description: string;
  }>({
    visible: false,
    type: 'info',
    title: '',
    description: '',
  });

  useEffect(() => {
    if (!dispatch) return;
    dispatch(fetchConsentsThunk('ALL'));
  }, [dispatch]);

  const handleSelectFilter = (nextFilter: ConsentFilter) => {
    setFilter(nextFilter);
    if (dispatch && !hasLoaded) {
      dispatch(fetchConsentsThunk('ALL'));
    }
  };

  const handleRefresh = useCallback(async () => {
    if (!dispatch) return;
    setRefreshing(true);
    try {
      await dispatch(fetchConsentsThunk('ALL'));
    } finally {
      setRefreshing(false);
    }
  }, [dispatch]);

  const mappedApiConsents = useMemo(
    () => apiConsents.map((item, idx) => mapConsentApiToItem(item, idx)),
    [apiConsents]
  );

  const sourceConsents = hasStore ? mappedApiConsents : standaloneConsents;

  const filteredConsents = useMemo(
    () =>
      sourceConsents.filter((c) => {
        if (filter === 'active') return c.status === 'active';
        if (filter === 'withdrawn') return c.status === 'withdrawn';
        return true;
      }),
    [sourceConsents, filter]
  );

  const handleToggleConsent = (item: ConsentItem) => {
    const mode: 'withdraw' | 'activate' =
      item.status === 'withdrawn' || item.status === 'not_given'
        ? 'activate'
        : 'withdraw';

    if (!hasStore) {
      setStandaloneConsents((prev) =>
        prev.map((c) => {
          if (c.id !== item.id) return c;
          if (mode === 'withdraw') {
            return {
              ...c,
              status: 'withdrawn',
              canWithdraw: false,
              subtitle: 'Withdrawn today',
            };
          }
          return {
            ...c,
            status: 'active',
            canWithdraw: true,
            subtitle: 'Given today',
          };
        })
      );
      if (mode === 'withdraw') {
        onWithdrawConsent?.(item);
      }
      return;
    }

    setConfirmAction({ mode, item });
  };

  const handleConfirmToggle = async () => {
    const pending = confirmAction;
    setConfirmAction(null);
    if (!pending || !dispatch) return;

    const { mode, item } = pending;

    if (mode === 'withdraw') {
      const targetConsentId = item.raw ? item.raw.id : item.id;
      if (!targetConsentId) {
        setFeedbackDialog({
          visible: true,
          type: 'warning',
          title: 'Could not withdraw consent',
          description: 'This consent record cannot be withdrawn right now.',
        });
        return;
      }
      try {
        const response = await dispatch(
          withdrawConsentThunk(targetConsentId)
        ).unwrap();
        onWithdrawConsent?.(item);
        setFeedbackDialog({
          visible: true,
          type: 'success',
          title: 'Consent withdrawn',
          description:
            response?.message ||
            'Consent withdrawn. HosynQ stops using this from now on.',
        });
      } catch (err: any) {
        setFeedbackDialog({
          visible: true,
          type: 'warning',
          title: 'Could not withdraw consent',
          description:
            typeof err === 'string'
              ? err
              : 'Please check your connection and try again.',
        });
        dispatch(fetchConsentsThunk('ALL'));
      }
      return;
    }

    // Re-activate withdrawn consent via POST /consents
    const kind = item.raw?.kind;
    if (!kind) return;
    try {
      await dispatch(
        giveConsentThunk({
          kind,
          memberId: item.raw?.member?.memberId,
          consentId: item.id,
        })
      ).unwrap();
      setFeedbackDialog({
        visible: true,
        type: 'success',
        title: 'Consent active',
        description: `${item.title} is active again.`,
      });
    } catch (err: any) {
      setFeedbackDialog({
        visible: true,
        type: 'warning',
        title: 'Could not activate consent',
        description:
          typeof err === 'string'
            ? err
            : 'Please check your connection and try again.',
      });
      dispatch(fetchConsentsThunk('ALL'));
    }
  };

  const handleDownloadPress = async () => {
    if (onDownloadLedger) {
      onDownloadLedger();
      return;
    }
    if (!dispatch) return;

    const storageOk = await ensureAndroidLegacyStoragePermission();
    if (!storageOk) return;

    try {
      const result = await dispatch(downloadConsentLedgerPdfThunk()).unwrap();
      if (!result.openedNatively) {
        const kb = Math.max(1, Math.round((result.byteLength || 0) / 1024));
        setFeedbackDialog({
          visible: true,
          type: 'info',
          title: 'Consent ledger PDF ready',
          description: `Verified ${result.fileName} (${kb} KB). Saving directly to device storage on this build requires native PDF storage support.`,
        });
      }
    } catch (err: any) {
      setFeedbackDialog({
        visible: true,
        type: 'warning',
        title: 'Download failed',
        description:
          typeof err === 'string'
            ? err
            : 'Could not download your consent ledger PDF.',
      });
    }
  };

  const showInitialSkeleton = hasStore && loading && !hasLoaded && apiConsents.length === 0;

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <StatusBar barStyle="light-content" />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={onBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Consent ledger</Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 100 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          dispatch ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#F0923A"
              colors={['#F0923A']}
            />
          ) : undefined
        }
      >
        <Text style={styles.headerSubtitle}>
          A record of every consent you’ve given. Withdraw any of them here.
        </Text>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
            onPress={() => handleSelectFilter('all')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={
              hasStore && counts ? `All (${counts.all})` : 'All'
            }
          >
            <Text
              style={[
                styles.filterChipText,
                filter === 'all' && styles.filterChipTextActive,
              ]}
            >
              All
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              filter === 'active' && styles.filterChipActive,
            ]}
            onPress={() => handleSelectFilter('active')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={
              hasStore && counts ? `Active (${counts.active})` : 'Active'
            }
          >
            <Text
              style={[
                styles.filterChipText,
                filter === 'active' && styles.filterChipTextActive,
              ]}
            >
              Active
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              filter === 'withdrawn' && styles.filterChipActive,
            ]}
            onPress={() => handleSelectFilter('withdrawn')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={
              hasStore && counts ? `Withdrawn (${counts.withdrawn})` : 'Withdrawn'
            }
          >
            <Text
              style={[
                styles.filterChipText,
                filter === 'withdrawn' && styles.filterChipTextActive,
              ]}
            >
              Withdrawn
            </Text>
          </TouchableOpacity>
        </View>

        {/* Consents List Card or Initial Skeleton */}
        {showInitialSkeleton ? (
          <ConsentLedgerSkeleton />
        ) : filteredConsents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather
              name="shield"
              size={28}
              color="#5D6C83"
              style={{ marginBottom: 10 }}
            />
            <Text style={styles.emptyTitle}>
              {filter === 'withdrawn'
                ? 'No withdrawn consents'
                : filter === 'active'
                ? 'No active consents'
                : 'No consents recorded yet'}
            </Text>
            <Text style={styles.emptySubtitle}>
              Any permissions you grant or withdraw appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            {filteredConsents.map((item, idx) => {
              const isWithdrawingThis =
                Boolean(submittingId) && submittingId === item.id;
              return (
                <React.Fragment key={`${item.id}-${idx}`}>
                  {idx > 0 && <View style={styles.divider} />}
                  <View style={styles.row}>
                    <View style={styles.rowInfo}>
                      <Text style={styles.rowTitle}>{item.title}</Text>
                      <Text style={styles.rowSubtitle}>{item.subtitle}</Text>
                    </View>

                    {isWithdrawingThis ? (
                      <ActivityIndicator size="small" color="#F0923A" />
                    ) : item.status === 'active' && item.canWithdraw ? (
                      item.raw?.kind === 'TERMS' ? (
                        <TouchableOpacity
                          style={styles.badgeActive}
                          onPress={() => handleToggleConsent(item)}
                          activeOpacity={0.75}
                          disabled={Boolean(submittingId)}
                          accessibilityRole="button"
                          accessibilityLabel={`Withdraw ${item.title}`}
                        >
                          <Text style={styles.badgeActiveText}>Active</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          onPress={() => handleToggleConsent(item)}
                          activeOpacity={0.7}
                          disabled={Boolean(submittingId)}
                          accessibilityRole="button"
                          accessibilityLabel={`Withdraw ${item.title}`}
                        >
                          <Text style={styles.withdrawBtnText}>Withdraw</Text>
                        </TouchableOpacity>
                      )
                    ) : item.status === 'active' ? (
                      <View style={styles.badgeActive}>
                        <Text style={styles.badgeActiveText}>Active</Text>
                      </View>
                    ) : item.status === 'not_given' ? (
                      <TouchableOpacity
                        style={styles.badgeNotGiven}
                        onPress={() => handleToggleConsent(item)}
                        activeOpacity={0.75}
                        disabled={Boolean(submittingId)}
                        accessibilityRole="button"
                        accessibilityLabel={`Allow ${item.title}`}
                      >
                        <Text style={styles.badgeNotGivenText}>Not given</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={styles.badgeWithdrawn}
                        onPress={() => handleToggleConsent(item)}
                        activeOpacity={0.75}
                        disabled={Boolean(submittingId)}
                        accessibilityRole="button"
                        accessibilityLabel={`Activate ${item.title}`}
                      >
                        <Text style={styles.badgeWithdrawnText}>Withdrawn</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Bottom Download Button */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 16) + 6 },
        ]}
      >
        <TouchableOpacity
          style={[styles.downloadBtn, downloadingPdf && styles.downloadBtnBusy]}
          onPress={handleDownloadPress}
          disabled={downloadingPdf}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Download ledger"
        >
          {downloadingPdf ? (
            <ActivityIndicator
              size="small"
              color="#F0923A"
              style={{ marginRight: 8 }}
            />
          ) : (
            <Feather
              name="download"
              size={18}
              color="#F0923A"
              style={{ marginRight: 8 }}
            />
          )}
          <Text style={styles.downloadBtnText}>
            {downloadingPdf ? 'Downloading ledger...' : 'Download ledger'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Withdraw / Re-activate / Allow Confirmation Dialog */}
      <AppDialog
        asModal={false}
        visible={Boolean(confirmAction)}
        type={confirmAction?.mode === 'activate' ? 'confirmation' : 'warning'}
        title={
          confirmAction?.mode === 'activate'
            ? confirmAction.item.status === 'not_given'
              ? `Allow ${confirmAction.item.title}?`
              : `Activate ${confirmAction.item.title}?`
            : confirmAction
            ? `Withdraw ${confirmAction.item.title}?`
            : 'Withdraw consent?'
        }
        description={
          confirmAction?.mode === 'activate'
            ? confirmAction.item.status === 'not_given'
              ? `Give consent for ${confirmAction.item.title}?`
              : `Allow HosynQ to use ${confirmAction.item.title} again?`
            : confirmAction
            ? confirmAction.item.raw?.kind === 'TERMS'
              ? 'Withdrawing Terms and Privacy Notice marks your account consent as withdrawn until you accept it again.'
              : `Stop using ${confirmAction.item.title} from now on? Previously stored records will not be erased.`
            : ''
        }
        primaryButtonText={
          confirmAction?.mode === 'activate'
            ? confirmAction.item.status === 'not_given'
              ? 'Allow'
              : 'Activate'
            : 'Withdraw'
        }
        primaryButtonVariant={
          confirmAction?.mode === 'activate' ? 'primary' : 'danger'
        }
        onPrimaryPress={handleConfirmToggle}
        secondaryButtonText="Cancel"
        onSecondaryPress={() => setConfirmAction(null)}
        onClose={() => setConfirmAction(null)}
      />

      {/* Result / Error Dialog */}
      <AppDialog
        asModal={false}
        visible={feedbackDialog.visible}
        type={feedbackDialog.type}
        title={feedbackDialog.title}
        description={feedbackDialog.description}
        primaryButtonText="OK"
        onPrimaryPress={() =>
          setFeedbackDialog((prev) => ({ ...prev, visible: false }))
        }
        onClose={() =>
          setFeedbackDialog((prev) => ({ ...prev, visible: false }))
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: '#0B1A2F',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  topBarRightPlaceholder: {
    width: 44,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#8A97AB',
    lineHeight: 20,
    marginBottom: 20,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  filterChip: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#3A4555',
    marginRight: 10,
  },
  filterChipActive: {
    backgroundColor: '#F0923A',
    borderColor: '#F0923A',
  },
  filterChipText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#C8D1DC',
  },
  filterChipTextActive: {
    color: '#0A1320',
    fontFamily: 'Roboto-Bold',
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
  },
  emptyCard: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    paddingHorizontal: 24,
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#8A97AB',
    textAlign: 'center',
    lineHeight: 19,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  rowInfo: {
    flex: 1,
    marginRight: 14,
  },
  rowTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  rowSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  withdrawBtnText: {
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: '#F0923A',
  },
  badgeActive: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#6FD9A6',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeActiveText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#6FD9A6',
  },
  badgeWithdrawn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#3A4555',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeWithdrawnText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#C8D1DC',
  },
  badgeNotGiven: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#4B5B73',
    backgroundColor: 'rgba(138, 151, 171, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeNotGivenText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#8A97AB',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 16,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: '#0B1A2F',
    borderTopWidth: 1,
    borderTopColor: '#1D314E',
  },
  downloadBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#3A4555',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadBtnBusy: {
    opacity: 0.75,
  },
  downloadBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
});
