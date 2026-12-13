import { useEffect, useRef } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, View } from "react-native";
import { MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import Svg, { Circle, Path } from "react-native-svg";
import { MansaIcon } from "./MansaIcon";

export function HomeProfileAvatar({ initials, photo, onProfile, onPhoto }: {
  initials: string | undefined;
  photo: string | undefined;
  onProfile: () => void;
  onPhoto: (() => void) | undefined;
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
        } : null]}>{initials}</Animated.Text> : <MansaIcon name="profile" color="#DBBD79" size={21} />}
      </View>
      <Animated.View pointerEvents="none" style={[styles.ring, { transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}>
        <Svg width={49} height={49} viewBox="0 0 49 49">
          <Circle cx={24.5} cy={24.5} r={23} stroke="#DDBD76" strokeOpacity={0.55} strokeWidth={0.9} fill="none" />
          <Path d="M24.5 1.5a23 23 0 0 1 17 7.5" stroke="#ECCA83" strokeOpacity={0.22} strokeWidth={4} strokeLinecap="round" fill="none" />
          <Path d="M24.5 1.5a23 23 0 0 1 17 7.5" stroke="#F0D38E" strokeWidth={1.4} strokeLinecap="round" fill="none" />
          <Circle cx={41.5} cy={9} r={2.2} fill="#F6D68C" />
        </Svg>
      </Animated.View>
    </MotionPressable>
    {canAdd && onPhoto ? <Animated.View style={[styles.cameraSlot, { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [7, 0] }) }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une photo de profil" hitSlop={9} onPress={onPhoto} style={styles.camera}><MansaIcon name="camera" color="#F1D697" size={12} /></Pressable>
    </Animated.View> : null}
  </View>;
}

const styles = StyleSheet.create({
  slot: { width: 49, height: 49 },
  avatar: { width: 49, height: 49, justifyContent: "center", alignItems: "center" },
  face: { width: 43, height: 43, borderRadius: 22, overflow: "hidden", backgroundColor: "#15171B", justifyContent: "center", alignItems: "center" },
  photo: { width: "100%", height: "100%" },
  initials: { color: "#F6F5F1", fontSize: 17, fontWeight: "700" },
  ring: { ...StyleSheet.absoluteFill },
  cameraSlot: { position: "absolute", right: -2, bottom: -1 },
  camera: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: "#967641", backgroundColor: "#202023", alignItems: "center", justifyContent: "center" },
});
