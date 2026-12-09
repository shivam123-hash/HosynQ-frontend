import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
} from 'react-native';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../../units/Colors';
import { Fonts } from '../../../units';

export interface FamilyOptionCardProps {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

const UNSELECTED_BORDER = 'rgba(255, 255, 255, 0.12)';
const UNSELECTED_BADGE_BORDER = 'rgba(255, 255, 255, 0.1)';
const SELECTED_BADGE_BORDER = 'rgba(240, 145, 58, 0.35)';
const UNSELECTED_RADIO_BORDER = 'rgba(255, 255, 255, 0.25)';

const FamilyOptionCard: React.FC<FamilyOptionCardProps> = ({
  id,
  title,
  description,
  icon,
  isSelected,
  onSelect,
}) => {
  // Colors, borders and glow (JS driver: color props can't run on the native driver)
  const selection = useRef(new Animated.Value(isSelected ? 1 : 0)).current;
  // Lift of the selected card above the unselected one (native driver)
  const lift = useRef(new Animated.Value(isSelected ? 1 : 0)).current;
  // Small press-down feedback while the finger is on the card (native driver)
  const press = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const toValue = isSelected ? 1 : 0;
    Animated.parallel([
      Animated.timing(selection, {
        toValue,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.spring(lift, {
        toValue,
        friction: 7,
        tension: 80,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isSelected, selection, lift]);

  const animatePress = (toValue: number) =>
    Animated.spring(press, {
      toValue,
      friction: 6,
      tension: 160,
      useNativeDriver: true,
    }).start();

  const outerAnimatedStyle = {
    transform: [
      {
        scale: Animated.multiply(
          lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] }),
          press,
        ),
      },
      {
        translateY: lift.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -3],
        }),
      },
    ],
  };

  const cardAnimatedStyle = {
    borderWidth: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.5],
    }),
    borderColor: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [UNSELECTED_BORDER, Colors.primary],
    }),
    shadowOpacity: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 0.35],
    }),
    elevation: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 8],
    }),
  };

  const badgeAnimatedStyle = {
    borderColor: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [UNSELECTED_BADGE_BORDER, SELECTED_BADGE_BORDER],
    }),
  };

  const radioAnimatedStyle = {
    borderWidth: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [1.5, 2],
    }),
    borderColor: selection.interpolate({
      inputRange: [0, 1],
      outputRange: [UNSELECTED_RADIO_BORDER, Colors.primary],
    }),
  };

  const radioInnerAnimatedStyle = {
    opacity: selection,
    transform: [{ scale: selection }],
  };

  return (
    <Animated.View style={[styles.outer, outerAnimatedStyle]}>
      <Pressable
        onPress={() => onSelect(id)}
        onPressIn={() => animatePress(0.97)}
        onPressOut={() => animatePress(1)}
      >
        <Animated.View style={[styles.cardContainer, cardAnimatedStyle]}>
          {/* Top Row: Icon Badge (Left) & Radio Button (Right) */}
          <View style={styles.topRow}>
            <Animated.View style={[styles.iconBadge, badgeAnimatedStyle]}>
              {icon}
            </Animated.View>

            {/* Radio Button */}
            <Animated.View style={[styles.radioOuter, radioAnimatedStyle]}>
              <Animated.View
                style={[styles.radioInner, radioInnerAnimatedStyle]}
              />
            </Animated.View>
          </View>

          {/* Content Below Top Row */}
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
};

export default FamilyOptionCard;

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    marginBottom: 16,
  },
  cardContainer: {
    width: '100%',
    borderRadius: 20,
    padding: 20,
    backgroundColor: Colors.cardBackground,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  title: {
    color: '#FFFFFF',
    fontSize: RFValue(14),
    fontFamily: Fonts.medium,
    marginBottom: 6,
  },
  description: {
    color: Colors.textSecondary,
    fontSize: RFValue(11),
    fontFamily: Fonts.light,
    lineHeight: RFValue(15),
  },
});

// <View style={styles.contentSection}>
//   <View style={styles.textSection}>
//     <Text style={styles.title}>Continue with email</Text>
//     <Text style={styles.subtitle}>
//       We'll email you a sign-in link. No password needed.
//     </Text>
//   </View>

//   {/* Email Input */}
//   <CommonInput
//     value={email}
//     onChangeText={handleEmailChange}
//     placeholder="priya.sharma@gmail.com"
//     keyboardType="email-address"
//     autoCapitalize="none"
//     autoCorrect={false}
//     activeBackgroundColor={Colors.cardBackground}
//     inactiveBackgroundColor="transparent"
//     activeBorderColor={
//       errorMessage ? '#E03137' : Colors.inputActiveBorder
//     }
//     inactiveBorderColor={errorMessage ? '#E03137' : Colors.border}
//     textColor={Colors.text}
//     placeholderTextColor={Colors.textSecondary}
//     containerStyle={styles.inputWrapperCustom}
//     inputContainerStyle={styles.inputContainerCustom}
//   />

//   {/* Error Message if any */}
//   {errorMessage ? (
//     <View style={styles.errorRow}>
//       <Feather
//         name="alert-circle"
//         size={16}
//         color="#E03137"
//         style={styles.errorIcon}
//       />
//       <Text style={styles.errorText}>{errorMessage}</Text>
//     </View>
//   ) : null}

//   {/* Send sign-in link Button */}
//   <CommonBtn
//     title="Send sign-in link"
//     onPress={handleSendLink}
//     loading={loading}
//     disabled={isButtonDisabled}
//     backgroundColor={!isButtonDisabled ? Colors.primary : '#4D3622'}
//     textColor={!isButtonDisabled ? '#FFFFFF' : '#8A7665'}
//     height={56}
//     borderRadius={28}
//     marginTop={errorMessage ? 14 : 20}
//     fontSize={RFValue(14)}
//   />
// </View>
