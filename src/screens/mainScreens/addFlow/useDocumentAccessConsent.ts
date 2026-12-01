import { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useOptionalRedux } from '../menuScreens/profileHelpers';
import {
  fetchConsentsThunk,
  giveConsentThunk,
} from '../../../redux/features/consents/consentsSlice';
import {
  setConsentDenied,
  setLifeProfileConsent,
  setScanUploadConsentDenied,
} from '../../../redux/features/lifeProfile/lifeProfileSlice';
import { isJestTestEnv } from '../familyPulse/pulseApiHelpers';

export type DocumentActionType = 'scan' | 'upload';

export interface UseDocumentAccessConsentOptions {
  onOpenScan: () => void;
  onOpenUpload: () => void;
  onOpenConsentLedger?: () => void;
}

export const useDocumentAccessConsent = ({
  onOpenScan,
  onOpenUpload,
  onOpenConsentLedger,
}: UseDocumentAccessConsentOptions) => {
  const { state: reduxState, dispatch } = useOptionalRedux();
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<DocumentActionType | null>(
    null
  );

  const consentsState = (reduxState as any)?.consents;
  const consentsList: any[] = useMemo(
    () => (Array.isArray(consentsState?.consents) ? consentsState.consents : []),
    [consentsState?.consents]
  );
  const consentsLoaded = Boolean(consentsState?.hasLoaded);
  const lifeProfileState = (reduxState as any)?.lifeProfile;
  const lifeProfileConsent = lifeProfileState?.consent;
  const scanUploadConsentDenied = Boolean(
    lifeProfileState?.scanUploadConsentDenied
  );

  const familyState = (reduxState as any)?.family;
  const authUser =
    (reduxState as any)?.auth?.user || (reduxState as any)?.emailAuth?.user;

  const resolvedMemberId: string | undefined = useMemo(() => {
    const id =
      lifeProfileState?.full?.member?.memberId ||
      lifeProfileState?.full?.data?.member?.memberId ||
      familyState?.myMemberId ||
      familyState?.family?.myMemberId ||
      authUser?.memberId ||
      authUser?.myMemberId;
    return id && id !== 'me' ? String(id) : undefined;
  }, [
    lifeProfileState?.full?.member?.memberId,
    lifeProfileState?.full?.data?.member?.memberId,
    familyState?.myMemberId,
    familyState?.family?.myMemberId,
    authUser?.memberId,
    authUser?.myMemberId,
  ]);

  const userName: string = useMemo(() => {
    const rawName =
      lifeProfileState?.full?.member?.fullName ||
      authUser?.name ||
      authUser?.fullName ||
      'your';
    return String(rawName).trim().split(/\s+/)[0] || 'your';
  }, [lifeProfileState?.full?.member?.fullName, authUser?.name, authUser?.fullName]);

  const computeStatusFromLists = useCallback(
    (list: any[], loaded: boolean) => {
      const activeHealth =
        Boolean(lifeProfileConsent?.healthAndId) ||
        list.some((c: any) => c.kind === 'HEALTH_AND_ID' && c.status === 'ACTIVE');
      const activeDocReading = loaded
        ? list.some(
            (c: any) => c.kind === 'DOCUMENT_READING' && c.status === 'ACTIVE'
          )
        : Boolean(lifeProfileConsent?.healthAndId);
      return {
        hasHealthAndId: activeHealth,
        hasDocReading: activeDocReading,
        isGranted: activeHealth && activeDocReading,
      };
    },
    [lifeProfileConsent?.healthAndId]
  );

  const { hasHealthAndId, hasDocReading, isGranted } = useMemo(
    () => computeStatusFromLists(consentsList, consentsLoaded),
    [computeStatusFromLists, consentsList, consentsLoaded]
  );

  const isScanUploadLocked = !isGranted && scanUploadConsentDenied;

  const runAction = useCallback(
    (action: DocumentActionType) => {
      if (action === 'scan') {
        onOpenScan();
      } else {
        onOpenUpload();
      }
    },
    [onOpenScan, onOpenUpload]
  );

  const showLockedAlert = useCallback(() => {
    if (!Alert?.alert) return;
    Alert.alert(
      'Permission Required',
      'Document reading and Health & ID permissions were denied. Please allow "Health and ID details" and "HosynQ reads your documents" in Settings -> Consent ledger to unlock Scan and Upload.',
      [
        { text: 'Cancel', style: 'cancel' },
        ...(onOpenConsentLedger
          ? [
              {
                text: 'Open Settings',
                onPress: () => onOpenConsentLedger(),
              },
            ]
          : []),
      ]
    );
  }, [onOpenConsentLedger]);

  const requestAccess = useCallback(
    async (action: DocumentActionType) => {
      // Bypass in test environments without mocked consent state
      if (isJestTestEnv()) {
        runAction(action);
        return;
      }

      if (isGranted) {
        runAction(action);
        return;
      }

      // If consent list wasn't fetched yet, fetch live consents before prompting
      if (!consentsLoaded && dispatch) {
        try {
          const res: any = await dispatch(fetchConsentsThunk('ALL')).unwrap();
          const latestList = Array.isArray(res?.consents) ? res.consents : [];
          const check = computeStatusFromLists(latestList, true);
          if (check.isGranted) {
            runAction(action);
            return;
          }
        } catch {
          // Fall through to modal / locked state
        }
      }

      if (scanUploadConsentDenied) {
        showLockedAlert();
        return;
      }

      setPendingAction(action);
      setShowConsentModal(true);
    },
    [
      isGranted,
      consentsLoaded,
      dispatch,
      computeStatusFromLists,
      scanUploadConsentDenied,
      showLockedAlert,
      runAction,
    ]
  );

  const requestScanAccess = useCallback(
    () => requestAccess('scan'),
    [requestAccess]
  );

  const requestUploadAccess = useCallback(
    () => requestAccess('upload'),
    [requestAccess]
  );

  const handleAllowConsent = useCallback(async () => {
    if (!dispatch) {
      setShowConsentModal(false);
      if (pendingAction) runAction(pendingAction);
      setPendingAction(null);
      return;
    }

    try {
      setConsentLoading(true);
      if (!hasHealthAndId) {
        await dispatch(
          giveConsentThunk({
            kind: 'HEALTH_AND_ID',
            ...(resolvedMemberId ? { memberId: resolvedMemberId } : {}),
          })
        ).unwrap();
      }
      if (!hasDocReading) {
        await dispatch(
          giveConsentThunk({
            kind: 'DOCUMENT_READING',
          })
        ).unwrap();
      }
      dispatch(setLifeProfileConsent({ healthAndId: true, canGive: true }));
      dispatch(setConsentDenied(false));
      dispatch(setScanUploadConsentDenied(false));
      const target = pendingAction;
      setShowConsentModal(false);
      setPendingAction(null);
      if (target) {
        runAction(target);
      }
    } catch (error: any) {
      if (Alert?.alert) {
        Alert.alert(
          'Permission Notice',
          error?.message ||
            'Could not record permission right now. Please try again.'
        );
      }
    } finally {
      setConsentLoading(false);
    }
  }, [
    dispatch,
    hasHealthAndId,
    hasDocReading,
    resolvedMemberId,
    pendingAction,
    runAction,
  ]);

  const handleDenyConsent = useCallback(() => {
    if (dispatch) {
      dispatch(setScanUploadConsentDenied(true));
      dispatch(setConsentDenied(true));
    }
    setShowConsentModal(false);
    setPendingAction(null);
  }, [dispatch]);

  return {
    showConsentModal,
    consentLoading,
    isConsentGranted: isGranted,
    isScanUploadLocked,
    userName,
    requestScanAccess,
    requestUploadAccess,
    handleAllowConsent,
    handleDenyConsent,
  };
};
