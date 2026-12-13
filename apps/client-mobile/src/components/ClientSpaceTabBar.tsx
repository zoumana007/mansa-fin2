import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet, Text, View } from "react-native";
import { MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import { MansaIcon, type MansaIconName } from "./MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, type ClientSpaceVisualKey } from "../theme/tokens";
import { tabPositionDuringDrag } from "../utils/client-tab-scrub";

type SpaceTab = { label: string; icon: MansaIconName; space: ClientSpaceVisualKey };

export function ClientSpaceTabBar<T extends SpaceTab>({ tabs, active, onSelect }: {
  tabs: readonly T[]; active: string; onSelect: (tab: T) => void;
}) {
  const [width, setWidth] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const selected = tabs.findIndex(tab => tab.label === active);
  const reduced = useReducedMotion();
  const x = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const startIndex = useRef(0);
  const slot = width / tabs.length;
  const tone = tabs[preview ?? selected]?.space;
  const theme = tone === undefined ? undefined : clientSpaceThemes[tone];

  useEffect(() => {
    if (reduced) { x.setValue(Math.max(0, selected) * slot); return; }
    const settle = Animated.spring(x, { toValue: Math.max(0, selected) * slot, damping: 22, stiffness: 245, mass: 0.75, useNativeDriver: true });
    settle.start();
    return () => settle.stop();
  }, [reduced, selected, slot, x]);

  const gesture = useMemo(() => {
    const position = (value: number) => value * slot;
    const clamp = (dx: number) => tabPositionDuringDrag(startIndex.current, dx, slot, tabs.length);
    const finish = (dx: number, cancelled: boolean) => {
      const target = cancelled ? selected : Math.round(clamp(dx));
      setPreview(null);
      if (reduced) { lift.setValue(0); x.setValue(position(Math.max(target, 0))); }
      else {
        Animated.parallel([
          Animated.spring(x, { toValue: position(Math.max(0, target)), damping: 22, stiffness: 245, useNativeDriver: true }),
          Animated.timing(lift, { toValue: 0, duration: 150, useNativeDriver: true }),
        ]).start();
      }
      if (!cancelled && tabs[target]) onSelect(tabs[target]);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => slot > 0 && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderGrant: (_, g) => {
        x.stopAnimation(); x.setValue(position(clamp(g.dx))); setPreview(Math.round(clamp(g.dx)));
        if (!reduced) Animated.timing(lift, { toValue: 1, duration: 120, useNativeDriver: true }).start();
      },
      onPanResponderMove: (_, g) => { const next = clamp(g.dx); x.setValue(position(next)); setPreview(Math.round(next)); },
      onPanResponderRelease: (_, g) => finish(g.dx, false),
      onPanResponderTerminate: () => finish(0, true),
    }).panHandlers;
  }, [tabs, slot, selected, reduced, lift, x, onSelect]);
  return <View style={styles.shell} accessibilityRole="tablist">
    <View style={styles.rail} {...gesture} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {slot > 0 && theme ? <Animated.View pointerEvents="none" style={[styles.lens, {
        width: slot - 4, backgroundColor: theme.glow, borderColor: theme.accent,
        transform: [
          { translateX: x },
          { scaleX: lift.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(1, 52 / Math.max(1, slot - 4))] }) },
          { scaleY: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
        ],
      }]}><View style={styles.reflection} /></Animated.View> : null}
      {tabs.map((tab, index) => {
        const selectedTab = selected === index;
        const highlighted = (preview ?? selected) === index;
        const accent = clientSpaceThemes[tab.space].accent;
        return <View key={tab.label} style={styles.cell} onTouchStart={() => { startIndex.current = index; }}>
          <MotionPressable accessibilityLabel={tab.label} accessibilityRole="tab" accessibilityState={{ selected: selectedTab }} onPress={() => onSelect(tab)} style={styles.tab}>
            <MansaIcon color={highlighted ? accent : colors.textMuted} name={tab.icon} size={20} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, highlighted && { color: accent }]}>{tab.label}</Text>
          </MotionPressable>
        </View>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  shell: { marginHorizontal: spacing.sm, marginBottom: spacing.xs, padding: 3, borderRadius: radius.pill, backgroundColor: "rgba(33,39,47,0.87)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(226,234,246,0.24)" },
  rail: { flexDirection: "row", minHeight: 49, position: "relative" },
  cell: { flex: 1 },
  tab: { minHeight: 49, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 2 },
  lens: { position: "absolute", left: 2, top: 1, bottom: 1, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, backgroundColor: colors.surfaceRaised, overflow: "hidden" },
  reflection: { position: "absolute", left: 10, right: 10, top: 1, height: 8, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.065)" },
  label: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
});
