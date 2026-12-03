import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MotionReductionProvider, useReducedMotion } from "@mansa/mobile-ui";
import * as SecureStore from "expo-secure-store";
import {
  clientMotionIsReduced,
  defaultMotionPreferences,
  parseClientMotionPreferences,
  type ClientMotionPreferences,
} from "../theme/client-motion";

const key = "mansa.client.device.motion.v1";
interface MotionSettings {
  preferences: ClientMotionPreferences;
  systemReduced: boolean;
  ready: boolean;
  saving: boolean;
  failed: boolean;
  save: (value: ClientMotionPreferences) => Promise<void>;
}

const MotionContext = createContext<MotionSettings | null>(null);

export function ClientMotionPreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(defaultMotionPreferences);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const write = useRef(false);
  const systemReduced = useReducedMotion();

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(key)
      .then((raw) => {
        if (active) setPreferences(parseClientMotionPreferences(raw));
      })
      .catch(() => {
        if (active) {
          setPreferences({ ...defaultMotionPreferences, level: "reduced" });
          setFailed(true);
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const state = useMemo<MotionSettings>(
    () => ({
      preferences,
      systemReduced,
      ready,
      saving,
      failed,
      save: async (value) => {
        if (!ready || write.current) return;
        write.current = true;
        setSaving(true);
        setFailed(false);
        try {
          await SecureStore.setItemAsync(key, JSON.stringify({ version: 1, ...value }));
          setPreferences(value);
        } catch {
          setFailed(true);
        } finally {
          write.current = false;
          setSaving(false);
        }
      },
    }),
    [preferences, systemReduced, ready, saving, failed],
  );

  return (
    <MotionContext.Provider value={state}>
      <MotionReductionProvider
        value={clientMotionIsReduced(preferences.level, systemReduced, ready)}
      >
        {children}
      </MotionReductionProvider>
    </MotionContext.Provider>
  );
}

export function useClientMotionSettings() {
  return useContext(MotionContext);
}
