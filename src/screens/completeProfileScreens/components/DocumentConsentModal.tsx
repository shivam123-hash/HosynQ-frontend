import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../../units/Colors';

export interface DocumentConsentModalProps {
  visible: boolean;
  loading?: boolean;
  userName?: string;
  onAllow: () => void;
  onDeny: () => void;
}

const DocumentConsentModal: React.FC<DocumentConsentModalProps> = ({
  visible,
  loading = false,
  userName = 'your',
  onAllow,
  onDeny,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDeny}
    >
      <TouchableWithoutFeedback onPress={loading ? undefined : onDeny}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalCard}>
              {/* Close Button */}
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onDeny}
                disabled={loading}
                activeOpacity={0.7}
              >
                <Feather name="x" size={20} color="#8E9CAE" />
              </TouchableOpacity>

              {/* Shield Icon Visual */}
              <View style={styles.visualContainer}>
                <View style={styles.outerRing}>
                  <View style={styles.innerCircle}>
                    <Feather name="shield" size={26} color="#F0913A" />
                  </View>
                </View>
              </View>

              {/* Title & Description */}
              <Text style={styles.title}>Permission required</Text>
              <Text style={styles.description}>
                {`Allow permission for document upload and reading. Your documents and health records are sensitive and securely protected.`}
              </Text>

              {/* Details Points Card */}
              <View style={styles.pointsCard}>
                {/* Point 1: Encryption */}
                <View style={styles.pointRow}>
                  <View style={[styles.pointIconBox, { borderColor: 'rgba(76, 195, 138, 0.4)', backgroundColor: 'rgba(76, 195, 138, 0.1)' }]}>
                    <Feather name="lock" size={15} color="#4CC38A" />
                  </View>
                  <View style={styles.pointTextContainer}>
                    <Text style={styles.pointTitle}>Encrypted & Private</Text>
                    <Text style={styles.pointSubtitle}>
                      Only authorized family members can access these records.
                    </Text>
                  </View>
                </View>

                <View style={styles.pointDivider} />

                {/* Point 2: Document Reading */}
                <View style={styles.pointRow}>
                  <View style={[styles.pointIconBox, { borderColor: 'rgba(56, 189, 248, 0.4)', backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
                    <Feather name="file-text" size={15} color="#38BDF8" />
                  </View>
                  <View style={styles.pointTextContainer}>
                    <Text style={styles.pointTitle}>Document Upload & Reading</Text>
                    <Text style={styles.pointSubtitle}>
                      Securely store ID cards, passport, and extract key details.
                    </Text>
                  </View>
                </View>

                <View style={styles.pointDivider} />

                {/* Point 3: Reminders */}
                <View style={styles.pointRow}>
                  <View style={[styles.pointIconBox, { borderColor: 'rgba(168, 85, 247, 0.4)', backgroundColor: 'rgba(168, 85, 247, 0.1)' }]}>
                    <Feather name="bell" size={15} color="#A855F7" />
                  </View>
                  <View style={styles.pointTextContainer}>
                    <Text style={styles.pointTitle}>Expiry Reminders</Text>
                    <Text style={styles.pointSubtitle}>
                      Get timely alerts before important documents expire.
                    </Text>
                  </View>
                </View>
              </View>

              {/* Action Buttons */}
              <TouchableOpacity
                style={[styles.allowButton, loading && styles.allowButtonDisabled]}
                onPress={onAllow}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.allowButtonText}>Allow permission</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.denyButton}
                onPress={onDeny}
                disabled={loading}
                activeOpacity={0.7}
              >
                <Text style={styles.denyButtonText}>Deny / Not now</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export default DocumentConsentModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#111C2E',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  visualContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  outerRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.25)',
    backgroundColor: 'rgba(240, 145, 58, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.45)',
    backgroundColor: '#18253B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: RFValue(17),
    fontFamily: 'Roboto-Bold',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    color: '#8E9CAE',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Regular',
    lineHeight: RFValue(17),
    textAlign: 'center',
    paddingHorizontal: 6,
    marginBottom: 18,
  },
  pointsCard: {
    width: '100%',
    backgroundColor: '#0D1524',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  pointIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  pointTextContainer: {
    flex: 1,
  },
  pointTitle: {
    color: '#FFFFFF',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Medium',
  },
  pointSubtitle: {
    color: '#8E9CAE',
    fontSize: RFValue(10.5),
    fontFamily: 'Roboto-Regular',
    marginTop: 2,
    lineHeight: RFValue(14),
  },
  pointDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    marginVertical: 4,
  },
  allowButton: {
    width: '100%',
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary || '#F0913A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  allowButtonDisabled: {
    opacity: 0.7,
  },
  allowButtonText: {
    color: '#FFFFFF',
    fontSize: RFValue(14),
    fontFamily: 'Roboto-SemiBold',
  },
  denyButton: {
    width: '100%',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  denyButtonText: {
    color: '#8E9CAE',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
  },
});
