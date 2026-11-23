import { createContext, useContext, useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

const motionReduction = createContext<boolean | null>(null);
export const MotionReductionProvider = motionReduction.Provider;

export function useReducedMotion(): boolean {
  const override = useContext(motionReduction);
  const managed = override !== null;
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    if (managed) return;
    let active = true;
    let preferenceChanged = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      preferenceChanged = true;
      if (active) setReducedMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active && !preferenceChanged) setReducedMotion(enabled);
      })
      .catch(() => {
        // Keep the conservative initial value or the more recent event.
      });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [managed]);

  return override ?? reducedMotion;
}
