import { colors, ConnectionBanner, ContentState } from "@mansa/mobile-ui";
import type { ConnectionState } from "@mansa/mobile-ui/connectivity";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { PersistedAgentSession } from "../api/agent-session";
import { AgentAuthApiError, logoutAgent, refreshAgentSession } from "../api/auth";
import { clearAgentSession, loadAgentSession, saveAgentSession } from "../api/session-storage";
import { AgentNavigation } from "../navigation/AgentNavigation";
import { AgentLoginScreen } from "../screens/AgentLoginScreen";
import { AgentOnboardingScreen } from "../screens/AgentOnboardingScreen";

export function AgentApp({
  // Expo injects public build-time variables as an untyped runtime map.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  apiBaseUrl = process.env.EXPO_PUBLIC_MANSA_API_URL ?? "",
  connectionState = "online",
}: {
  apiBaseUrl?: string;
  connectionState?: ConnectionState;
}) {
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [session, setSession] = useState<PersistedAgentSession | null>(null);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const stored = await loadAgentSession();
        if (stored === null) return;
        if (stored.apiBaseUrl !== apiBaseUrl.replace(/\/$/, "")) {
          await clearAgentSession();
          return;
        }
        if (connectionState !== "online") {
          setSession(stored);
          return;
        }
        try {
          const refreshed = await refreshAgentSession(stored);
          await saveAgentSession(refreshed);
          setSession(refreshed);
        } catch (error) {
          if (error instanceof AgentAuthApiError && (error.status === 401 || error.status === 403))
            await clearAgentSession();
          else setSession(stored);
        }
      } catch {
        setSession(null);
      } finally {
        setRestoring(false);
      }
    })();
  }, [apiBaseUrl, connectionState]);

  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    const delay = Math.max(
      30_000,
      new Date(session.accessTokenExpiresAt).getTime() - Date.now() - 60_000,
    );
    const timeout = setTimeout(() => {
      void refreshAgentSession(session)
        .then(async (refreshed) => {
          await saveAgentSession(refreshed);
          setSession(refreshed);
        })
        .catch(async (error: unknown) => {
          if (
            error instanceof AgentAuthApiError &&
            (error.status === 401 || error.status === 403)
          ) {
            await clearAgentSession();
            setSession(null);
          }
        });
    }, delay);
    return () => {
      clearTimeout(timeout);
    };
  }, [connectionState, session]);

  const authenticated = async (authenticatedSession: PersistedAgentSession) => {
    await saveAgentSession(authenticatedSession);
    setSession(authenticatedSession);
  };

  const signOut = async () => {
    const current = session;
    await clearAgentSession();
    setSession(null);
    if (current !== null)
      await logoutAgent(current).catch(() => {
        // Local tokens are erased; remote tokens can expire server-side.
      });
  };

  let content;
  if (restoring) content = <ContentState message="Restauration de la session…" state="loading" />;
  else if (!onboardingComplete)
    content = (
      <AgentOnboardingScreen
        onContinue={() => {
          setOnboardingComplete(true);
        }}
      />
    );
  else if (apiBaseUrl.length === 0)
    content = <ContentState message="L’URL de l’API Mansa n’est pas configurée." state="error" />;
  else if (session === null)
    content = <AgentLoginScreen apiBaseUrl={apiBaseUrl} onAuthenticated={authenticated} />;
  else
    content = (
      <AgentNavigation connectionState={connectionState} onLogout={signOut} session={session} />
    );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <ConnectionBanner state={connectionState} />
        {content}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ safeArea: { backgroundColor: colors.background, flex: 1 } });
