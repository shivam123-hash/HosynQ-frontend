import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';

export interface DocumentPage {
  label: string;
  uri: string;
}

export interface DocumentPagesViewerProps {
  visible: boolean;
  title: string;
  pages: DocumentPage[];
  onClose: () => void;
}

const toImageUri = (uri: string) =>
  uri.startsWith('file://') || uri.startsWith('http') || uri.startsWith('data:')
    ? uri
    : `file://${uri}`;

/** Full-screen viewer for a document's pages: swipe between front and back. */
const DocumentPagesViewer: React.FC<DocumentPagesViewerProps> = ({
  visible,
  title,
  pages,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (visible) setIndex(0);
  }, [visible]);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  const current = pages[index];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {pages.length > 0 && current ? (
              <Text style={styles.subtitle}>
                {pages.length > 1
                  ? `${current.label} · ${index + 1} of ${pages.length}`
                  : current.label}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close preview"
          >
            <Feather name="x" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {pages.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No preview image available</Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScrollEnd}
            style={styles.pager}
          >
            {pages.map((page) => (
              <View key={page.label} style={[styles.page, { width }]}>
                <Image
                  source={{ uri: toImageUri(page.uri) }}
                  style={styles.image}
                  resizeMode="contain"
                />
              </View>
            ))}
          </ScrollView>
        )}

        {pages.length > 1 ? (
          <View style={[styles.dots, { paddingBottom: insets.bottom + 20 }]}>
            {pages.map((page, i) => (
              <View
                key={page.label}
                style={[styles.dot, i === index && styles.dotActive]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Modal>
  );
};

export default DocumentPagesViewer;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 9, 18, 0.97)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerText: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    color: '#FFFFFF',
    fontSize: RFValue(15),
    fontFamily: 'Roboto-Bold',
  },
  subtitle: {
    color: '#8E9BAE',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Regular',
    marginTop: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: '#8E9BAE',
    fontSize: RFValue(14),
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 12,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  dotActive: {
    width: 20,
    backgroundColor: '#F0913A',
  },
});
