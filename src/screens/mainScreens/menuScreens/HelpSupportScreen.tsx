import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StatusBar,
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../../../units/Colors';

export interface HelpFaqArticle {
  id: string;
  category: string;
  question: string;
  summary: string;
  steps: string[];
  tip: string;
}

export const HELP_FAQ_ARTICLES: HelpFaqArticle[] = [
  {
    id: 'invite-family',
    category: 'FAMILY',
    question: 'How do I invite my family?',
    summary:
      'Invite partners, parents, or household members so everyone stays synced across shared lists, calendar events, and reminders.',
    steps: [
      'Open the Family Hub from your home screen header.',
      'Tap Invite member and enter their phone number and role in the family.',
      'Send the invitation — we text them an invite link that stays active for 7 days.',
      'You can also tap Share invite link to send it via WhatsApp, Messages, or another app.',
    ],
    tip: 'Each invited member signs in with their own phone number while sharing your family space.',
  },
  {
    id: 'ai-brief',
    category: 'AI BRIEF',
    question: 'How does the AI brief work?',
    summary:
      'The AI brief pulls together your upcoming schedule, due tasks, Family Vault renewals, and household activity into one clear daily summary.',
    steps: [
      'Open the Pulse tab to view your latest brief for the day.',
      'With HosynQ Premium, you receive daily, weekly, and monthly AI briefs along with smart planning suggestions.',
      'Customize when you hear about new briefs in Menu → Notifications → AI brief.',
    ],
    tip: 'You can manage whether HosynQ reads documents for smart features anytime in Menu → Security → Consent ledger.',
  },
  {
    id: 'location-visibility',
    category: 'PRIVACY & LOCATION',
    question: 'Who can see my location?',
    summary:
      'Your location and saved places are private to your HosynQ family group and are never visible to anyone outside your family.',
    steps: [
      'Only verified members inside your own family space can see shared status or Compass updates.',
      'Saved places and Compass alerts remain invisible to outsiders and third parties.',
      'Review or turn off Location sharing consent anytime under Menu → Security → Consent ledger.',
      'You can also mute Compass location notifications under Menu → Notifications → Location.',
    ],
    tip: 'Withdrawing Location sharing consent takes effect immediately.',
  },
  {
    id: 'cancel-premium',
    category: 'SUBSCRIPTION',
    question: 'How do I cancel Premium?',
    summary:
      'You can cancel your HosynQ Premium subscription directly from the app in just a few taps—no support ticket needed.',
    steps: [
      'Open the side menu and tap Subscription.',
      'Tap Cancel subscription under your active plan options.',
      'Pick an optional cancellation reason and confirm.',
    ],
    tip: 'Your Premium benefits stay active until the end of the current billing period, and you won’t be charged again.',
  },
];

interface FaqAccordionItemProps {
  article: HelpFaqArticle;
  isExpanded: boolean;
  onToggle: () => void;
}

const FaqAccordionItem: React.FC<FaqAccordionItemProps> = ({
  article,
  isExpanded,
  onToggle,
}) => {
  const expandAnim = useRef(new Animated.Value(isExpanded ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(expandAnim, {
      toValue: isExpanded ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isExpanded, expandAnim]);

  const chevronRotate = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '90deg'],
  });

  const contentTranslateY = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
  });

  return (
    <View>
      <TouchableOpacity
        style={styles.faqRow}
        onPress={onToggle}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={article.question}
        accessibilityState={{ expanded: isExpanded }}
      >
        <Text
          style={[
            styles.faqText,
            isExpanded && styles.faqTextExpanded,
          ]}
        >
          {article.question}
        </Text>
        <Animated.View style={{ transform: [{ rotate: chevronRotate }] }}>
          <Feather
            name="chevron-right"
            size={18}
            color={isExpanded ? '#F0913A' : '#5A6880'}
          />
        </Animated.View>
      </TouchableOpacity>

      {isExpanded && (
        <Animated.View
          style={[
            styles.accordionBody,
            {
              opacity: expandAnim,
              transform: [{ translateY: contentTranslateY }],
            },
          ]}
        >
          <Text style={styles.accordionSummary}>{article.summary}</Text>

          <View style={styles.stepsBox}>
            {article.steps.map((step, idx) => (
              <View
                key={step}
                style={[styles.stepRow, idx > 0 && styles.stepRowSpaced]}
              >
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>

          <View style={styles.tipBanner}>
            <Feather
              name="info"
              size={14}
              color="#F0913A"
              style={styles.tipIcon}
            />
            <Text style={styles.tipText}>{article.tip}</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
};

export interface HelpSupportScreenProps {
  onBack?: () => void;
  onSearch?: (query: string) => void;
  onSelectFaq?: (faqQuestion: string) => void;
  onSelectCategory?: (category: string) => void;
  onContactSupport?: () => void;
}

export const HelpSupportScreen: React.FC<HelpSupportScreenProps> = ({
  onBack,
  onSearch,
  onSelectFaq,
  onContactSupport,
}) => {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (
      Platform.OS === 'android' &&
      typeof UIManager?.setLayoutAnimationEnabledExperimental === 'function'
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return HELP_FAQ_ARTICLES;
    }
    return HELP_FAQ_ARTICLES.filter((item) => {
      const haystack = [
        item.question,
        item.category,
        item.summary,
        item.tip,
        ...item.steps,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery]);

  const handleToggleFaq = (article: HelpFaqArticle) => {
    if (typeof LayoutAnimation?.configureNext === 'function') {
      LayoutAnimation.configureNext({
        duration: 240,
        create: {
          type: LayoutAnimation.Types.easeInEaseOut,
          property: LayoutAnimation.Properties.opacity,
        },
        update: {
          type: LayoutAnimation.Types.easeInEaseOut,
        },
        delete: {
          type: LayoutAnimation.Types.easeInEaseOut,
          property: LayoutAnimation.Properties.opacity,
        },
      });
    }

    const nextExpanded = expandedId === article.id ? null : article.id;
    setExpandedId(nextExpanded);
    if (nextExpanded) {
      onSelectFaq?.(article.question);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      <View style={styles.innerContent}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onBack}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Feather name="chevron-left" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.topBarTitle}>Help and support</Text>

          <View style={styles.circlePlaceholder} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 32 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Search Input Bar */}
          <View style={styles.searchBar}>
            <Feather name="search" size={18} color="#8A97AB" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search help"
              placeholderTextColor="#8A97AB"
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                onSearch?.(text);
              }}
              selectionColor="#F0913A"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  onSearch?.('');
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Feather name="x" size={16} color="#8A97AB" />
              </TouchableOpacity>
            )}
          </View>

          {/* Section: POPULAR / MATCHING TOPICS */}
          <Text style={styles.sectionLabel}>
            {searchQuery.trim() ? 'MATCHING TOPICS' : 'POPULAR'}
          </Text>

          {filteredFaqs.length > 0 ? (
            <View style={styles.card}>
              {filteredFaqs.map((faq, index) => (
                <React.Fragment key={faq.id}>
                  {index > 0 && <View style={styles.divider} />}
                  <FaqAccordionItem
                    article={faq}
                    isExpanded={expandedId === faq.id}
                    onToggle={() => handleToggleFaq(faq)}
                  />
                </React.Fragment>
              ))}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Feather name="help-circle" size={22} color="#8A97AB" />
              <Text style={styles.emptyTitle}>No matching help topics</Text>
              <Text style={styles.emptySubtitle}>
                Try another search term or send us a message below.
              </Text>
            </View>
          )}

          {/* Contact Support Card */}
          <TouchableOpacity
            style={[styles.card, styles.contactCard]}
            onPress={onContactSupport}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Contact support"
          >
            <View style={styles.contactLeft}>
              <View style={[styles.iconBox, { borderColor: '#F0913A' }]}>
                <Feather name="message-square" size={18} color="#F0913A" />
              </View>
              <View style={styles.contactTextColumn}>
                <Text style={styles.contactTitle}>Contact support</Text>
                <Text style={styles.contactSubtitle}>We usually reply within 24 hours</Text>
              </View>
            </View>
            <Feather name="chevron-right" size={18} color="#5A6880" />
          </TouchableOpacity>
        </ScrollView>
      </View>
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
  },
  searchBar: {
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.transparent,
    borderWidth: 1.5,
    borderColor: Colors.handleMuted,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    backgroundColor: Colors.transparent,
    color: Colors.white,
    fontSize: 15,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: Colors.textSecondaryMuted,
    letterSpacing: 1.2,
    marginTop: 24,
    marginBottom: 10,
  },
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    overflow: 'hidden',
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderBold,
  },
  faqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  faqText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
    flex: 1,
    paddingRight: 12,
  },
  faqTextExpanded: {
    color: Colors.primary,
  },
  accordionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 2,
  },
  accordionSummary: {
    fontSize: 13.5,
    color: Colors.textLightMuted,
    lineHeight: 20,
    marginBottom: 12,
  },
  stepsBox: {
    backgroundColor: Colors.cardInset,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    padding: 12,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  stepRowSpaced: {
    marginTop: 10,
  },
  stepBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 1,
  },
  stepBadgeText: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
  stepText: {
    flex: 1,
    fontSize: 13.5,
    color: Colors.white,
    lineHeight: 19.5,
  },
  tipBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surfaceElevated2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceNavyBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tipIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  tipText: {
    flex: 1,
    fontSize: 12.5,
    color: Colors.textLightMuted,
    lineHeight: 18,
  },
  emptyCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    paddingVertical: 24,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondaryMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  contactCard: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  contactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  contactTextColumn: {
    flex: 1,
  },
  contactTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  contactSubtitle: {
    fontSize: 13,
    color: Colors.textSecondaryMuted,
    marginTop: 2,
  },
});

export default HelpSupportScreen;
