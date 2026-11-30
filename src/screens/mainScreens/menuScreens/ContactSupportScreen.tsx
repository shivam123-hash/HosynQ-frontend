import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Switch,
  ScrollView,
  Image,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../../../units/Colors';
import { getDeviceInfo } from '../../../units/DeviceInfo';
import {
  AppDialog,
  AppImagePickerBottomSheet,
  SelectedImage,
} from '../../../components';
import {
  MAX_SUPPORT_APP_VERSION_LENGTH,
  MAX_SUPPORT_DEVICE_INFO_LENGTH,
  MAX_SUPPORT_MESSAGE_LENGTH,
  MAX_SUPPORT_SCREENSHOTS,
  SUPPORT_TOPICS,
  SupportScreenshotFile,
  supportServices,
  validateSupportScreenshot,
} from '../../../services/supportServices';
import { getProfile } from '../../../redux/features/mobileFlow/authSlice';
import { useOptionalRedux } from './profileHelpers';

const APP_VERSION = '1.0.0';

export interface ContactSupportScreenProps {
  onClose?: () => void;
  onSubmit?: (data: {
    category: string;
    description: string;
    includeDeviceInfo: boolean;
    hasScreenshots: boolean;
  }) => void;
  onAddScreenshot?: () => void;
  userEmail?: string;
  deviceInfo?: string;
}

export const ContactSupportScreen: React.FC<ContactSupportScreenProps> = ({
  onClose,
  onSubmit,
  onAddScreenshot,
  userEmail: userEmailProp,
  deviceInfo: deviceInfoProp,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const authUser = reduxState?.auth?.user;
  const useStandaloneFallback = !hasStore;

  const [selectedCategory, setSelectedCategory] = useState<string>(
    SUPPORT_TOPICS[0]
  );
  const [description, setDescription] = useState<string>(
    useStandaloneFallback
      ? 'The Scan button closes the app after I take a photo.'
      : ''
  );
  const [includeDeviceInfo, setIncludeDeviceInfo] = useState(true);
  const [screenshots, setScreenshots] = useState<SupportScreenshotFile[]>([]);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{
    visible: boolean;
    type: 'success' | 'warning';
    title: string;
    description: string;
    shouldGoBackOnConfirm: boolean;
  }>({
    visible: false,
    type: 'warning',
    title: '',
    description: '',
    shouldGoBackOnConfirm: false,
  });

  useEffect(() => {
    if (dispatch && !authUser) {
      dispatch(getProfile());
    }
  }, [dispatch, authUser]);

  const resolvedEmail: string | null =
    userEmailProp ??
    authUser?.email ??
    (useStandaloneFallback ? 'priya.sharma@example.com' : null);

  const runtimeDeviceInfo = useMemo(() => {
    const raw = (deviceInfoProp ?? getDeviceInfo()).trim();
    return raw.slice(0, MAX_SUPPORT_DEVICE_INFO_LENGTH);
  }, [deviceInfoProp]);

  const displayDeviceSubtitle = deviceInfoProp
    ? deviceInfoProp
    : `${runtimeDeviceInfo} · HosynQ ${APP_VERSION}`;

  const handleSelectImage = (picked: SelectedImage) => {
    setShowImagePicker(false);
    if (screenshots.length >= MAX_SUPPORT_SCREENSHOTS) {
      setDialogState({
        visible: true,
        type: 'warning',
        title: 'Screenshot limit reached',
        description: `You can attach up to ${MAX_SUPPORT_SCREENSHOTS} screenshots.`,
        shouldGoBackOnConfirm: false,
      });
      return;
    }

    const file: SupportScreenshotFile = {
      uri: picked.path,
      type: picked.mime || 'image/jpeg',
      name:
        picked.fileName ||
        `screenshot-${screenshots.length + 1}.${
          picked.mime?.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'
        }`,
      size: picked.size,
    };

    const validationErr = validateSupportScreenshot(file);
    if (validationErr) {
      setDialogState({
        visible: true,
        type: 'warning',
        title: 'Cannot attach screenshot',
        description: validationErr,
        shouldGoBackOnConfirm: false,
      });
      return;
    }

    setScreenshots((prev) =>
      prev.length < MAX_SUPPORT_SCREENSHOTS ? [...prev, file] : prev
    );
  };

  const handleRemoveScreenshot = (idxToRemove: number) => {
    setScreenshots((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleSend = async () => {
    setInlineError(null);
    const trimmedMessage = description.trim();
    const trimmedTopic = selectedCategory.trim();

    if (!trimmedTopic) {
      setInlineError('Please choose a topic.');
      return;
    }
    if (!trimmedMessage) {
      setInlineError('Please tell us what happened before sending.');
      return;
    }

    if (!hasStore && onSubmit) {
      onSubmit({
        category: trimmedTopic,
        description: trimmedMessage,
        includeDeviceInfo,
        hasScreenshots: screenshots.length > 0,
      });
      return;
    }

    if (submitting) return;
    setSubmitting(true);

    try {
      const res = await supportServices.createSupportRequest({
        topic: trimmedTopic,
        message: trimmedMessage,
        ...(includeDeviceInfo
          ? {
              deviceInfo: runtimeDeviceInfo,
              appVersion: APP_VERSION.slice(0, MAX_SUPPORT_APP_VERSION_LENGTH),
            }
          : {}),
        screenshots,
      });

      const replyNote = res?.request?.replyEmail
        ? ` We’ll reply to ${res.request.replyEmail}.`
        : '';

      setDialogState({
        visible: true,
        type: 'success',
        title: 'Message sent',
        description: `${res?.message || 'Thanks, we got your message.'}${replyNote}`,
        shouldGoBackOnConfirm: true,
      });
    } catch (error: any) {
      const status = error?.response?.status;
      const serverMsg = error?.response?.data?.message || error?.message;
      const normalizedMsg = Array.isArray(serverMsg)
        ? serverMsg.join(', ')
        : String(serverMsg || 'Unable to send your message right now.');

      let title = 'Could not send message';
      let body = normalizedMsg;

      if (status === 429) {
        title = 'Too many requests';
        body =
          'Please wait a few minutes before sending another support request.';
      } else if (status === 503) {
        title = 'Screenshot uploads unavailable';
        body =
          normalizedMsg ||
          'Image uploads are not configured on this server right now. Try removing screenshots and sending again.';
      }

      setDialogState({
        visible: true,
        type: 'warning',
        title,
        description: body,
        shouldGoBackOnConfirm: false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const canSend =
    !submitting &&
    (!hasStore || description.trim().length > 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      <View style={styles.innerContent}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Feather name="x" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.topBarTitle}>Contact support</Text>

          <View style={styles.circlePlaceholder} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Section: WHAT'S IT ABOUT? */}
          <Text style={styles.sectionLabel}>WHAT’S IT ABOUT?</Text>
          <View style={styles.chipsRow}>
            {SUPPORT_TOPICS.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.chip,
                    isSelected ? styles.chipActive : styles.chipInactive,
                  ]}
                  onPress={() => setSelectedCategory(cat)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={cat}
                >
                  <Text
                    style={[
                      styles.chipText,
                      isSelected ? styles.chipTextActive : styles.chipTextInactive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Input Label & Textarea */}
          <View style={styles.inputLabelRow}>
            <Text style={styles.inputLabel}>Tell us what happened</Text>
            <Text style={styles.charCounter}>
              {description.length}/{MAX_SUPPORT_MESSAGE_LENGTH}
            </Text>
          </View>
          <TextInput
            style={styles.textArea}
            value={description}
            onChangeText={(txt) => {
              setDescription(txt);
              if (inlineError) setInlineError(null);
            }}
            multiline
            maxLength={MAX_SUPPORT_MESSAGE_LENGTH}
            textAlignVertical="top"
            selectionColor="#F0913A"
            placeholder="Describe the issue..."
            placeholderTextColor="#8A97AB"
            accessibilityLabel="Tell us what happened input"
          />

          {inlineError ? (
            <View style={styles.inlineErrorRow}>
              <Feather
                name="alert-circle"
                size={15}
                color="#F26B6B"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.inlineErrorText}>{inlineError}</Text>
            </View>
          ) : null}

          {/* Section: SCREENSHOTS */}
          <View style={styles.screenshotsHeader}>
            <Text style={styles.sectionLabelInline}>SCREENSHOTS</Text>
            <Text style={styles.optionalText}>
              {hasStore
                ? `Optional · ${screenshots.length}/${MAX_SUPPORT_SCREENSHOTS}`
                : 'Optional'}
            </Text>
          </View>

          <View style={styles.screenshotsRow}>
            {useStandaloneFallback && screenshots.length === 0 ? (
              <View style={styles.screenshotThumbnail} />
            ) : null}

            {screenshots.map((item, idx) => (
              <View key={`${item.uri}-${idx}`} style={styles.screenshotWrap}>
                <Image
                  source={{ uri: item.uri }}
                  style={styles.screenshotThumbImage}
                />
                <TouchableOpacity
                  style={styles.removeScreenshotBtn}
                  onPress={() => handleRemoveScreenshot(idx)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove screenshot ${idx + 1}`}
                >
                  <Feather name="x" size={12} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ))}

            {screenshots.length < MAX_SUPPORT_SCREENSHOTS ? (
              <TouchableOpacity
                style={styles.addScreenshotBox}
                onPress={() => {
                  if (onAddScreenshot) {
                    onAddScreenshot();
                  } else {
                    setShowImagePicker(true);
                  }
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Add screenshot"
              >
                <Feather name="plus" size={22} color="#F0913A" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Include device info card */}
          <View style={styles.deviceInfoCard}>
            <View style={styles.deviceInfoTextColumn}>
              <Text style={styles.deviceInfoTitle}>
                Include device and app info
              </Text>
              <Text style={styles.deviceInfoSubtitle}>
                {displayDeviceSubtitle}
              </Text>
            </View>
            <Switch
              value={includeDeviceInfo}
              onValueChange={setIncludeDeviceInfo}
              trackColor={{ false: Colors.borderBold, true: Colors.primary }}
              thumbColor={Colors.white}
              accessibilityLabel="Include device and app info switch"
            />
          </View>
        </ScrollView>
      </View>

      {/* Fixed Bottom Action Container */}
      <View
        style={[
          styles.bottomContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 8 },
        ]}
      >
        <Text style={styles.replyNotice}>
          {resolvedEmail
            ? `We’ll reply to ${resolvedEmail}`
            : 'Add an email in Account settings so we can reply to you.'}
        </Text>

        <TouchableOpacity
          style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
          onPress={handleSend}
          disabled={!canSend}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Send"
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Feather
                name="send"
                size={18}
                color="#FFFFFF"
                style={styles.sendIcon}
              />
              <Text style={styles.sendButtonText}>Send</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <AppImagePickerBottomSheet
        visible={showImagePicker}
        title="Attach screenshot"
        subtitle="JPEG, PNG, WebP or HEIC up to 8 MB (max 3)"
        cropping={false}
        onSelectImage={handleSelectImage}
        onClose={() => setShowImagePicker(false)}
      />

      <AppDialog
        asModal={false}
        visible={dialogState.visible}
        type={dialogState.type}
        title={dialogState.title}
        description={dialogState.description}
        primaryButtonText="OK"
        onPrimaryPress={() => {
          const goBack = dialogState.shouldGoBackOnConfirm;
          setDialogState((prev) => ({ ...prev, visible: false }));
          if (goBack) {
            if (onSubmit) {
              onSubmit({
                category: selectedCategory.trim(),
                description: description.trim(),
                includeDeviceInfo,
                hasScreenshots: screenshots.length > 0,
              });
            } else {
              onClose?.();
            }
          }
        }}
        onClose={() => {
          const goBack = dialogState.shouldGoBackOnConfirm;
          setDialogState((prev) => ({ ...prev, visible: false }));
          if (goBack) {
            if (onSubmit) {
              onSubmit({
                category: selectedCategory.trim(),
                description: description.trim(),
                includeDeviceInfo,
                hasScreenshots: screenshots.length > 0,
              });
            } else {
              onClose?.();
            }
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  innerContent: {
    flex: 1,
    paddingHorizontal: 24,
  },
  topBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.handleMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circlePlaceholder: {
    width: 44,
    height: 44,
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    letterSpacing: -0.3,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 10,
    paddingBottom: 24,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: Colors.textSecondaryMuted,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  chip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: Colors.primary,
  },
  chipInactive: {
    backgroundColor: '#132235',
    borderWidth: 1,
    borderColor: '#22354A',
  },
  chipText: {
    fontSize: 14,
  },
  chipTextActive: {
    color: '#0A111E',
    fontFamily: 'Roboto-Bold',
  },
  chipTextInactive: {
    color: '#CAD4DF',
    fontFamily: 'Roboto-Medium',
  },
  inputLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  inputLabel: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
  },
  charCounter: {
    fontSize: 12,
    color: Colors.textSecondaryMuted,
  },
  textArea: {
    height: 120,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: Colors.cardBackground,
    padding: 16,
    color: Colors.white,
    fontSize: 15,
    lineHeight: 22,
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  inlineErrorText: {
    fontSize: 13,
    color: '#F26B6B',
    fontFamily: 'Roboto-Medium',
  },
  screenshotsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 12,
  },
  sectionLabelInline: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: Colors.textSecondaryMuted,
    letterSpacing: 1.2,
  },
  optionalText: {
    fontSize: 13,
    color: Colors.textSecondaryMuted,
  },
  screenshotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  screenshotThumbnail: {
    width: 64,
    height: 96,
    borderRadius: 12,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    marginRight: 12,
  },
  screenshotWrap: {
    position: 'relative',
    marginRight: 12,
  },
  screenshotThumbImage: {
    width: 64,
    height: 96,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    backgroundColor: Colors.cardBackground,
  },
  removeScreenshotBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#1F3352',
    borderWidth: 1,
    borderColor: '#3A4F70',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addScreenshotBox: {
    width: 64,
    height: 96,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.handleMuted,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.cardBackground,
  },
  deviceInfoCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    padding: 16,
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deviceInfoTextColumn: {
    flex: 1,
    paddingRight: 12,
  },
  deviceInfoTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  deviceInfoSubtitle: {
    fontSize: 13,
    color: Colors.textSecondaryMuted,
    marginTop: 4,
  },
  bottomContainer: {
    paddingHorizontal: 24,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.borderBold,
    backgroundColor: Colors.background,
  },
  replyNotice: {
    fontSize: 13,
    color: Colors.textSecondaryMuted,
    textAlign: 'center',
    marginBottom: 12,
  },
  sendButton: {
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.55,
  },
  sendIcon: {
    marginRight: 8,
  },
  sendButtonText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
});
