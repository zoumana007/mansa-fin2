import { useEffect, useRef } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, View } from "react-native";
import { MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { MansaIcon } from "./MansaIcon";

export function HomeProfileAvatar({ initials, photo, onProfile, onPhoto, accent }: {
  initials: string | undefined;
  photo: string | undefined;
  onProfile: () => void;
  onPhoto: (() => void) | undefined;
  accent: string;
}) {
  const reduced = useReducedMotion();
  const orbit = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  const canAdd = photo === undefined && initials !== undefined && onPhoto !== undefined;
  useEffect(() => {
    orbit.setValue(0);
    reveal.setValue(reduced ? 1 : 0);
    if (reduced) return;
    const ring = Animated.loop(Animated.timing(orbit, {
      toValue: 1, duration: 3300, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    ring.start();
    const entrance = canAdd ? Animated.timing(reveal, {
      toValue: 1, delay: 240, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false,
    }) : null;
    entrance?.start();
    return () => { ring.stop(); entrance?.stop(); };
  }, [canAdd, orbit, reveal, reduced]);
  return <View style={styles.slot}>
    <MotionPressable accessibilityRole="button" accessibilityLabel="Ouvrir mon profil Mansa" onPress={onProfile} style={styles.avatar}>
      <View pointerEvents="none" style={styles.face}>
        {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : initials ? <Animated.Text style={[styles.initials, canAdd ? {
          transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }],
        } : null]}>{initials}</Animated.Text> : <MansaIcon name="profile" color={accent} size={21} />}
      </View>
      <Animated.View pointerEvents="none" style={[styles.ring, { transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}>
        <Svg width={65} height={65} viewBox="0 0 65 65">
          <Defs>
            <LinearGradient id="avatarRim" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0" stopColor={accent} stopOpacity={0.92} />
              <Stop offset="0.46" stopColor={accent} stopOpacity={0.15} />
              <Stop offset="1" stopColor={accent} stopOpacity={0.92} />
            </LinearGradient>
            <RadialGradient id="avatarGlow">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.78} />
              <Stop offset="0.28" stopColor={accent} stopOpacity={0.68} />
              <Stop offset="0.68" stopColor={accent} stopOpacity={0.17} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={32.5} cy={32.5} r={23} stroke="url(#avatarRim)" strokeWidth={1.15} fill="none" />
          <Circle cx={32.5} cy={32.5} r={21.3} stroke={accent} strokeOpacity={0.16} strokeWidth={0.7} fill="none" />
          <Path d="M31 9.55 A23 23 0 0 1 53.1 22 M12 43 A23 23 0 0 0 32 55.5" stroke="url(#avatarRim)" strokeWidth={3.1} strokeOpacity={0.29} strokeLinecap="round" fill="none" />
          <Circle cx={48.8} cy={16.2} r={10} fill="url(#avatarGlow)" />
          <Circle cx={16.2} cy={48.8} r={9} fill="url(#avatarGlow)" opacity={0.88} />
          <Circle cx={48.8} cy={16.2} r={2.5} fill={accent} />
          <Circle cx={16.2} cy={48.8} r={2.2} fill={accent} />
          <Circle cx={48.8} cy={16.2} r={1.25} fill="#FFFBF1" />
          <Circle cx={16.2} cy={48.8} r={1.1} fill="#FFFBF1" />
        </Svg>
      </Animated.View>
    </MotionPressable>
    {canAdd && onPhoto ? <Animated.View style={[styles.cameraSlot, { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [7, 0] }) }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une photo de profil" hitSlop={9} onPress={onPhoto} style={[styles.camera, { borderColor: accent }]}><MansaIcon name="camera" color={accent} size={12} /></Pressable>
    </Animated.View> : null}
  </View>;
}

const styles = StyleSheet.create({
  slot: { width: 49, height: 49 },
  avatar: { width: 49, height: 49, justifyContent: "center", alignItems: "center" },
  face: { width: 43, height: 43, borderRadius: 22, overflow: "hidden", backgroundColor: "#15171B", justifyContent: "center", alignItems: "center" },
  photo: { width: "100%", height: "100%" },
  initials: { color: "#F6F5F1", fontSize: 17, fontWeight: "700" },
  ring: { position: "absolute", left: -8, top: -8, width: 65, height: 65 },
  cameraSlot: { position: "absolute", right: -2, bottom: -1 },
  camera: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: "#967641", backgroundColor: "#202023", alignItems: "center", justifyContent: "center" },
});
