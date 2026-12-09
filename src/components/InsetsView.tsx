import React from 'react';
import { StyleProp, View, ViewProps, ViewStyle } from 'react-native';
import { Edge, useSafeAreaInsets } from 'react-native-safe-area-context';

interface InsetsViewProps extends ViewProps {
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
}

/**
 * Like react-native-safe-area-context's <SafeAreaView>, but the padding is
 * there on the very first frame.
 *
 * The native SafeAreaView works out its insets after it is laid out, so on
 * Android a screen that mounts (e.g. switching bottom tabs) is drawn once
 * without the status-bar padding and then jumps down: a visible flick. The
 * insets from useSafeAreaInsets() are already known, so this never moves.
 */
export const InsetsView: React.FC<InsetsViewProps> = ({
  edges = ['top', 'right', 'bottom', 'left'],
  style,
  children,
  ...rest
}) => {
  const insets = useSafeAreaInsets();
  const padding: ViewStyle = {
    paddingTop: edges.includes('top') ? insets.top : undefined,
    paddingRight: edges.includes('right') ? insets.right : undefined,
    paddingBottom: edges.includes('bottom') ? insets.bottom : undefined,
    paddingLeft: edges.includes('left') ? insets.left : undefined,
  };
  return (
    <View style={[style, padding]} {...rest}>
      {children}
    </View>
  );
};

export default InsetsView;
