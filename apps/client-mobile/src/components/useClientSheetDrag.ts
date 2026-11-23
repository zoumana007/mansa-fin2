import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder } from "react-native";
import { useReducedMotion } from "@mansa/mobile-ui";

export function useClientSheetDrag(onClose: () => void) {
  const reduced = useReducedMotion();
  const [dragY] = useState(() => new Animated.Value(0));
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    if (reduced) dragY.setValue(0);
    return () => {
      dragY.stopAnimation();
    };
  }, [dragY, reduced]);

  const { panHandlers } = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, { dx, dy }) => dy > 8 && Math.abs(dx) < 24,
        onPanResponderGrant: () => {
          dragY.stopAnimation();
        },
        onPanResponderMove: (_event, { dy }) => {
          if (!reduced) dragY.setValue(Math.max(0, dy));
        },
        onPanResponderRelease: (_event, { dy }) => {
          if (dy >= 88) {
            close.current();
          } else if (!reduced) {
            Animated.timing(dragY, {
              toValue: 0,
              duration: 180,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
              isInteraction: false,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          dragY.setValue(0);
        },
      }),
    [dragY, reduced],
  );

  return { dragY, panHandlers };
}
