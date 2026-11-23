import type { ReactNode } from "react";
import { useLayoutEffect, useState } from "react";
import {
  Animated,
  Pressable,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { motionPressFeedback } from "./motion-feedback";
import { useReducedMotion } from "./useReducedMotion";

const PRESS_SCALE = motionPressFeedback.scale;
const PRESS_DURATION_MS = motionPressFeedback.durationMs;

export function MotionPressable({
  accessibilityHint,
  accessibilityLabel,
  accessibilityRole = "button",
  accessibilityState,
  children,
  disabled = false,
  onPress,
  containerStyle,
  style,
}: {
  accessibilityHint?: string;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  children: ReactNode;
  disabled?: boolean;
  onPress: () => void;
  /** Style appliqué au conteneur tactile ; utile lorsqu’un item doit occuper une part du layout. */
  containerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));

  useLayoutEffect(() => {
    if (reducedMotion || disabled) scale.setValue(1);
    return () => {
      scale.stopAnimation();
    };
  }, [disabled, reducedMotion, scale]);

  const animate = (toValue: number) => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }
    Animated.timing(scale, {
      duration: PRESS_DURATION_MS,
      toValue,
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  };

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ ...accessibilityState, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={containerStyle}
      onPressIn={() => {
        animate(PRESS_SCALE);
      }}
      onPressOut={() => {
        animate(1);
      }}
    >
      {({ pressed }) => (
        <Animated.View
          style={[style, { opacity: disabled ? 0.45 : pressed ? 0.9 : 1, transform: [{ scale }] }]}
        >
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}

export { motionPressFeedback } from "./motion-feedback";
