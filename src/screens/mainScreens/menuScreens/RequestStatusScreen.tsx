import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { AppDialog } from '../../../components';
import { RequestStatusSkeleton } from '../../../components/SkeletonLoader';
import { DataRequestApiItem } from '../../../services/dataRequestsServices';
import {
  cancelDataRequestThunk,
  deleteDataRequestThunk,
  downloadDataRequestThunk,
  fetchDataRequestDetailThunk,
} from '../../../redux/features/dataRequests/dataRequestsSlice';
import { formatDateTimeIST } from './ConsentLedgerScreen';
import { getDataRequestStatusBadge } from './DataRequestsScreen';
import { useOptionalRedux } from './profileHelpers';
import { ensureAndroidLegacyStoragePermission } from '../../../utils/permissions';

export interface RequestStatusScreenProps {
  onBack?: () => void;
  onCancelRequest?: () => void;
  onDeleted?: () => void;
  requestId?: string;
  requestTitle?: string;
  status?: string;
}

const getDefaultKindTitle = (kind?: DataRequestApiItem['kind']): string => {
  switch (kind) {
    case 'CORRECT':
      return 'Correct my data';
    case 'ERASE':
      return 'Erase my data';
    case 'EXPORT':
    default:
      return 'Export my data';
  }
};

export const RequestStatusScreen: React.FC<RequestStatusScreenProps> = ({
  onBack,
  onCancelRequest,
  onDeleted,
  requestId = 'DR-20261102-0042',
  requestTitle = 'Export my data',
  status = 'In progress',
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const drState = (reduxState as any)?.dataRequests;
  const selectedRequest: DataRequestApiItem | null = drState?.selectedRequest ?? null;
  const requests: DataRequestApiItem[] = drState?.requests ?? [];
  const replyWithinDays: number = drState?.replyWithinDays ?? 30;
  const detailLoading: boolean = drState?.detailLoading ?? false;
  const cancelling: boolean = drState?.cancelling ?? false;
  const deleting: boolean = drState?.deleting ?? false;
  const downloading: boolean = drState?.downloading ?? false;

  const [refreshing, setRefreshing] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'cancel' | 'delete' | null>(
    null
  );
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

  const isUuidLike =
    Boolean(requestId) &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      requestId
    );

  useEffect(() => {
    if (!dispatch || !requestId || (!isUuidLike && requestId.startsWith('DR-'))) {
      return;
    }
    dispatch(fetchDataRequestDetailThunk(requestId));
  }, [dispatch, requestId, isUuidLike]);

  const handleRefresh = useCallback(async () => {
    if (!dispatch || !requestId) return;
    setRefreshing(true);
    try {
      await dispatch(fetchDataRequestDetailThunk(requestId));
    } finally {
      setRefreshing(false);
    }
  }, [dispatch, requestId]);

  const activeRequest: DataRequestApiItem | null = hasStore
    ? selectedRequest?.id === requestId
      ? selectedRequest
      : requests.find((r) => r.id === requestId) ?? selectedRequest
    : null;

  const handleStandaloneCancel = () => {
    Alert.alert(
      'Cancel request',
      'Are you sure you want to cancel this data request?',
      [
        { text: 'Keep request', style: 'cancel' },
        {
          text: 'Cancel request',
          style: 'destructive',
          onPress: onCancelRequest,
        },
      ]
    );
  };

  const handleConfirmAction = async () => {
    const mode = confirmMode;
    setConfirmMode(null);
    if (!mode || !dispatch || !activeRequest) return;

    if (mode === 'cancel') {
      try {
        const res = await dispatch(
          cancelDataRequestThunk(activeRequest.id)
        ).unwrap();
        onCancelRequest?.();
        setFeedbackDialog({
          visible: true,
          type: 'info',
          title: 'Request cancelled',
          description: res?.message || 'Your data request has been cancelled.',
        });
      } catch (err: any) {
        setFeedbackDialog({
          visible: true,
          type: 'warning',
          title: 'Could not cancel request',
          description:
            typeof err === 'string'
              ? err
              : 'This request can no longer be cancelled.',
        });
      }
      return;
    }

    try {
      await dispatch(deleteDataRequestThunk(activeRequest.id)).unwrap();
      if (onDeleted) {
        onDeleted();
      } else {
        onBack?.();
      }
    } catch (err: any) {
      setFeedbackDialog({
        visible: true,
        type: 'warning',
        title: 'Could not remove request',
        description:
          typeof err === 'string'
            ? err
            : 'Cancel this request before removing it.',
      });
    }
  };

  const handleDownloadData = async () => {
    if (!dispatch || !activeRequest) return;
    const storageOk = await ensureAndroidLegacyStoragePermission();
    if (!storageOk) return;
    try {
      const result = await dispatch(
        downloadDataRequestThunk({
          id: activeRequest.id,
          filenameCode: activeRequest.requestId,
        })
      ).unwrap();
      if (!result.openedNatively) {
        const kb = Math.max(1, Math.round((result.byteLength || 0) / 1024));
        setFeedbackDialog({
          visible: true,
          type: 'success',
          title: 'Data export ready',
          description: `Prepared ${result.fileName} (${kb} KB JSON export).`,
        });
      }
    } catch (err: any) {
      setFeedbackDialog({
        visible: true,
        type: 'warning',
        title: 'Download unavailable',
        description:
          typeof err === 'string'
            ? err
            : 'Could not download your data export right now.',
      });
      dispatch(fetchDataRequestDetailThunk(activeRequest.id));
    }
  };

  const showInitialSkeleton = hasStore && detailLoading && !activeRequest;

  const badge = activeRequest
    ? getDataRequestStatusBadge(activeRequest.status)
    : {
        label: status,
        borderColor: '#F7C08E',
        textColor: '#F7C08E',
      };

  const displayTitle = activeRequest
    ? activeRequest.subject?.trim() || getDefaultKindTitle(activeRequest.kind)
    : requestTitle;

  const displayCode = activeRequest ? activeRequest.requestId : requestId;

  const isExport = !activeRequest || activeRequest.kind === 'EXPORT';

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

        <Text style={styles.topBarTitle}>Request status</Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom:
              Math.max(insets.bottom, 16) +
              (activeRequest?.canDownload ? 150 : 96),
          },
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
        {showInitialSkeleton ? (
          <RequestStatusSkeleton />
        ) : !hasStore || !activeRequest ? (
          /* Standalone fallback (used when rendered outside Redux in unit tests) */
          <>
            <View style={styles.badgeWrapper}>
              <View style={styles.badgeInProgress}>
                <Text style={styles.badgeInProgressText}>{status}</Text>
              </View>
            </View>

            <Text style={styles.requestTitle}>{requestTitle}</Text>
            <Text style={styles.requestIdText}>Request ID {requestId}</Text>

            <View style={styles.timelineCard}>
              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  <Feather name="check-circle" size={20} color="#6FD9A6" />
                </View>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepTitle}>Request received</Text>
                  <Text style={styles.stepSubtitle}>Mon, 2 Nov · 10:30 AM</Text>
                </View>
              </View>
              <View style={styles.divider} />

              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  <Feather name="check-circle" size={20} color="#6FD9A6" />
                </View>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepTitle}>Identity checked</Text>
                  <Text style={styles.stepSubtitle}>
                    Mon, 2 Nov · 10:32 AM · OTP
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />

              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  <View style={styles.loaderArc} />
                </View>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepTitle}>Preparing your file</Text>
                  <Text style={styles.stepSubtitle}>
                    Usually takes up to 48 hours
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />

              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  <View style={styles.pendingCircle} />
                </View>
                <View style={styles.stepInfo}>
                  <Text style={[styles.stepTitle, { color: '#6D7D93' }]}>
                    Ready to download
                  </Text>
                  <Text style={[styles.stepSubtitle, { color: '#5D6C83' }]}>
                    We’ll notify you and email a secure link
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.lockInfoCard}>
              <Feather
                name="lock"
                size={18}
                color="#8A97AB"
                style={{ marginRight: 12, marginTop: 2 }}
              />
              <Text style={styles.lockInfoText}>
                The download link works for 7 days and only after you sign in.
              </Text>
            </View>
          </>
        ) : (
          /* Live API Request Status Detail */
          <>
            <View style={styles.badgeWrapper}>
              <View
                style={[styles.statusBadge, { borderColor: badge.borderColor }]}
              >
                <Text style={[styles.statusBadgeText, { color: badge.textColor }]}>
                  {badge.label}
                </Text>
              </View>
            </View>

            <Text style={styles.requestTitle}>{displayTitle}</Text>
            <Text style={styles.requestIdText}>Request ID {displayCode}</Text>

            {/* Request Note/Message Summary for CORRECT / ERASE */}
            {activeRequest.message ? (
              <View style={styles.messageCard}>
                <Text style={styles.messageLabel}>REQUEST DETAILS</Text>
                <Text style={styles.messageText}>{activeRequest.message}</Text>
              </View>
            ) : null}

            {/* 4-Step Progress Timeline */}
            <View style={styles.timelineCard}>
              {/* Step 1: Request received */}
              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  <Feather name="check-circle" size={20} color="#6FD9A6" />
                </View>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepTitle}>Request received</Text>
                  <Text style={styles.stepSubtitle}>
                    {formatDateTimeIST(activeRequest.receivedAt)}
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />

              {/* Step 2: Identity checked */}
              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  <Feather name="check-circle" size={20} color="#6FD9A6" />
                </View>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepTitle}>Identity checked</Text>
                  <Text style={styles.stepSubtitle}>
                    {`${formatDateTimeIST(
                      activeRequest.identityCheckedAt || activeRequest.receivedAt
                    )} · ${
                      activeRequest.identityMethod === 'EMAIL'
                        ? 'Email code'
                        : 'OTP'
                    }`}
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />

              {/* Step 3: Preparation / Review */}
              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  {activeRequest.status === 'CANCELLED' ? (
                    <Feather name="x-circle" size={20} color="#8A97AB" />
                  ) : isExport &&
                    (activeRequest.status === 'READY' ||
                      activeRequest.status === 'DONE' ||
                      activeRequest.status === 'EXPIRED') ? (
                    <Feather name="check-circle" size={20} color="#6FD9A6" />
                  ) : !isExport && activeRequest.status === 'DONE' ? (
                    <Feather name="check-circle" size={20} color="#6FD9A6" />
                  ) : (
                    <View style={styles.loaderArc} />
                  )}
                </View>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepTitle}>
                    {isExport
                      ? activeRequest.status === 'CANCELLED'
                        ? 'File preparation cancelled'
                        : activeRequest.status === 'READY' ||
                          activeRequest.status === 'DONE' ||
                          activeRequest.status === 'EXPIRED'
                        ? 'File prepared'
                        : 'Preparing your file'
                      : activeRequest.status === 'CANCELLED'
                      ? 'Review cancelled'
                      : activeRequest.status === 'DONE'
                      ? 'Request reviewed'
                      : 'Reviewing your request'}
                  </Text>
                  <Text style={styles.stepSubtitle}>
                    {isExport
                      ? activeRequest.readyAt
                        ? formatDateTimeIST(activeRequest.readyAt)
                        : 'Usually ready immediately after confirmation'
                      : activeRequest.doneAt
                      ? formatDateTimeIST(activeRequest.doneAt)
                      : `We reply within ${replyWithinDays} days`}
                  </Text>
                </View>
              </View>
              <View style={styles.divider} />

              {/* Step 4: Final Outcome */}
              <View style={styles.stepRow}>
                <View style={styles.iconContainer}>
                  {activeRequest.status === 'READY' ||
                  activeRequest.status === 'DONE' ? (
                    <Feather name="check-circle" size={20} color="#6FD9A6" />
                  ) : activeRequest.status === 'EXPIRED' ? (
                    <Feather name="alert-circle" size={20} color="#F26B6B" />
                  ) : activeRequest.status === 'CANCELLED' ? (
                    <Feather name="x-circle" size={20} color="#8A97AB" />
                  ) : (
                    <View style={styles.pendingCircle} />
                  )}
                </View>
                <View style={styles.stepInfo}>
                  <Text
                    style={[
                      styles.stepTitle,
                      activeRequest.status === 'IN_PROGRESS' && {
                        color: '#6D7D93',
                      },
                    ]}
                  >
                    {isExport
                      ? activeRequest.status === 'EXPIRED'
                        ? 'Download link expired'
                        : activeRequest.status === 'CANCELLED'
                        ? 'Request cancelled'
                        : 'Ready to download'
                      : activeRequest.status === 'CANCELLED'
                      ? 'Request cancelled'
                      : 'Completed'}
                  </Text>
                  <Text
                    style={[
                      styles.stepSubtitle,
                      activeRequest.status === 'IN_PROGRESS' && {
                        color: '#5D6C83',
                      },
                    ]}
                  >
                    {isExport
                      ? activeRequest.status === 'READY' &&
                        activeRequest.downloadExpiresAt
                        ? `Available until ${formatDateTimeIST(
                            activeRequest.downloadExpiresAt
                          )}`
                        : activeRequest.status === 'EXPIRED'
                        ? 'Start a new export request to download your data'
                        : activeRequest.status === 'CANCELLED' &&
                          activeRequest.cancelledAt
                        ? formatDateTimeIST(activeRequest.cancelledAt)
                        : 'We’ll notify you and email a secure link'
                      : activeRequest.status === 'DONE' && activeRequest.doneAt
                      ? formatDateTimeIST(activeRequest.doneAt)
                      : activeRequest.status === 'CANCELLED' &&
                        activeRequest.cancelledAt
                      ? formatDateTimeIST(activeRequest.cancelledAt)
                      : 'We’ll notify you once processed'}
                  </Text>
                </View>
              </View>
            </View>

            {isExport ? (
              <View style={styles.lockInfoCard}>
                <Feather
                  name="lock"
                  size={18}
                  color="#8A97AB"
                  style={{ marginRight: 12, marginTop: 2 }}
                />
                <Text style={styles.lockInfoText}>
                  {`The download link works for ${
                    activeRequest.downloadValidDays || 7
                  } days and only after you sign in.`}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Fixed Bottom Action Bar */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 16) + 12 },
        ]}
      >
        {!hasStore || !activeRequest ? (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleStandaloneCancel}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cancel request"
          >
            <Text style={styles.cancelButtonText}>Cancel request</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.bottomActionsStack}>
            {activeRequest.canDownload ? (
              <TouchableOpacity
                style={[styles.downloadBtn, downloading && styles.btnBusy]}
                onPress={handleDownloadData}
                disabled={downloading}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Download my data"
              >
                {downloading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Feather
                      name="download"
                      size={18}
                      color="#FFFFFF"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.downloadBtnText}>Download my data</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : null}

            {activeRequest.canCancel ? (
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setConfirmMode('cancel')}
                disabled={cancelling}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Cancel request"
              >
                {cancelling ? (
                  <ActivityIndicator size="small" color="#F06A6A" />
                ) : (
                  <Text style={styles.cancelButtonText}>Cancel request</Text>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setConfirmMode('delete')}
                disabled={deleting}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Remove request"
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#F06A6A" />
                ) : (
                  <Text style={styles.removeButtonText}>Remove from list</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Cancel / Remove Confirmation Dialog */}
      <AppDialog
        asModal={false}
        visible={Boolean(confirmMode)}
        type="warning"
        title={
          confirmMode === 'delete'
            ? 'Remove from history?'
            : 'Cancel this request?'
        }
        description={
          confirmMode === 'delete'
            ? 'This removes the request record from your Data requests list.'
            : 'Are you sure you want to cancel this data request?'
        }
        primaryButtonText={
          confirmMode === 'delete' ? 'Remove request' : 'Cancel request'
        }
        primaryButtonVariant="danger"
        onPrimaryPress={handleConfirmAction}
        secondaryButtonText={
          confirmMode === 'delete' ? 'Keep' : 'Keep request'
        }
        onSecondaryPress={() => setConfirmMode(null)}
        onClose={() => setConfirmMode(null)}
      />

      {/* Info / Error Dialog */}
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
  badgeWrapper: {
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
  statusBadgeText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
  },
  badgeInProgress: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#F7C08E',
    backgroundColor: 'transparent',
  },
  badgeInProgressText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#F7C08E',
  },
  requestTitle: {
    fontSize: 28,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  requestIdText: {
    fontSize: 14,
    color: '#8A97AB',
    marginBottom: 22,
  },
  messageCard: {
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
    marginBottom: 16,
  },
  messageLabel: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: '#5D6C83',
    letterSpacing: 1,
    marginBottom: 6,
  },
  messageText: {
    fontSize: 14,
    color: '#E2E8F0',
    lineHeight: 20,
  },
  timelineCard: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 16,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  iconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  loaderArc: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    borderColor: '#F0923A',
    borderRightColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  pendingCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#35455C',
    backgroundColor: 'transparent',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginHorizontal: 18,
  },
  stepInfo: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  stepSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  lockInfoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
    marginBottom: 24,
  },
  lockInfoText: {
    flex: 1,
    fontSize: 13,
    color: '#8A97AB',
    lineHeight: 18,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#0B1A2F',
    borderTopWidth: 1,
    borderTopColor: '#1F3352',
    paddingTop: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomActionsStack: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  downloadBtn: {
    width: '100%',
    height: 50,
    borderRadius: 16,
    backgroundColor: '#F0923A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnBusy: {
    opacity: 0.75,
  },
  downloadBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  cancelButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 24,
  },
  cancelButtonText: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#F06A6A',
  },
  removeButtonText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#9AA8BC',
  },
});
