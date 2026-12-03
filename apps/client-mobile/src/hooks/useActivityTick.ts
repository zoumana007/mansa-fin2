import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import type { AudioPlayer } from "expo-audio";
import tick from "../../assets/activity-tick.wav";

export function useActivityTick(enabled: boolean) {
  const activePlayer = useRef<AudioPlayer | null>(null);
  const seeking = useRef(false);
  useEffect(() => {
    if (!enabled || (Platform.OS !== "ios" && Platform.OS !== "android")) return;
    let active = true;
    const isActive = () => active;
    void (async () => {
      try {
        const { createAudioPlayer, setAudioModeAsync } = await import("expo-audio");
        if (!isActive()) return;
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: false,
          interruptionMode: "mixWithOthers",
          shouldPlayInBackground: false,
        });
        if (!isActive()) return;
        activePlayer.current = createAudioPlayer(tick);
      } catch {
        // Feedback is optional, including on an older native build without Expo Audio.
      }
    })();
    return () => {
      active = false;
      const player = activePlayer.current;
      activePlayer.current = null;
      seeking.current = false;
      try {
        player?.remove();
      } catch {
        // Native playback teardown never affects the financial screen.
      }
    };
  }, [enabled]);

  return useCallback(() => {
    const player = activePlayer.current;
    if (player === null || seeking.current || AppState.currentState !== "active") return;
    seeking.current = true;
    void (async () => {
      try {
        if (!player.isLoaded || player.playing) return;
        await player.seekTo(0);
        if (activePlayer.current === player && AppState.currentState === "active") player.play();
      } catch {
        // No retries or queued playback when the native player is unavailable.
      } finally {
        if (activePlayer.current === player) seeking.current = false;
      }
    })();
  }, []);
}
