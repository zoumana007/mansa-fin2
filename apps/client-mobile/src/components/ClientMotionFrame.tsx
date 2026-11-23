import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { useReducedMotion } from "@mansa/mobile-ui";
import { resolveClientMotion, type ClientMotionKind } from "../theme/client-motion";
import { useClientMotionSettings } from "./ClientMotionPreferences";

/** Animates the incoming layer without keeping an outgoing screen or remounting children. */
export function ClientMotionFrame({
  children,
  route,
  kind,
  enabled = true,
}: {
  children: ReactNode;
  route: string;
  kind: ClientMotionKind;
  enabled?: boolean;
}) {
  const reduced = useReducedMotion();
  const level = useClientMotionSettings()?.preferences.level ?? "subtle";
  const previousRoute = useRef(route);
  const [opacity] = useState(() => new Animated.Value(1));
  const [offset] = useState(() => new Animated.Value(0));

  useLayoutEffect(() => {
    const transition = resolveClientMotion(
      kind,
      reduced || !enabled,
      previousRoute.current !== route,
      level,
    );
    previousRoute.current = route;
    opacity.setValue(transition.opacity);
    offset.setValue(transition.offset);
    if (transition.duration === 0) return;
    const options = {
      duration: transition.duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    };
    const animation = Animated.parallel([
      Animated.timing(opacity, { ...options, toValue: 1 }),
      Animated.timing(offset, { ...options, toValue: 0 }),
    ]);
    animation.start();
    return () => {
      animation.stop();
    };
  }, [enabled, kind, level, offset, opacity, reduced, route]);

  return (
    <Animated.View style={[styles.frame, { opacity, transform: [{ translateY: offset }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ frame: { flex: 1 } });
