import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ConnectionBanner } from "../components/ConnectionBanner";
import { MainNavigation } from "../navigation/MainNavigation";
import { OnboardingScreen, type OnboardingContext } from "../screens/OnboardingScreen";
import { colors } from "../theme/tokens";
import type { PersistedClientSession } from "../api/client-session";
import type { ConnectionState } from "../utils/connectivity";
import { AuthApiError, logout, refreshSession } from "../api/auth";
import { clearSession, loadSession, saveSession } from "../api/session-storage";
import { ContentState } from "../components/ContentState";
import { LoginScreen } from "../screens/LoginScreen";
import { RegisterScreen } from "../screens/RegisterScreen";
import { PasswordRecoveryScreen } from "../screens/PasswordRecoveryScreen";
import { SplashScreen } from "../screens/SplashScreen";

export function ClientApp({
  // Expo injects public build-time variables as an untyped runtime map.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  apiBaseUrl = process.env.EXPO_PUBLIC_MANSA_API_URL ?? "",
  // Expo injects public build-time variables as an untyped runtime map.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  environment = process.env.EXPO_PUBLIC_MANSA_ENVIRONMENT ?? "local",
  connectionState = "online",
}: {
  apiBaseUrl?: string;
  environment?: string;
  connectionState?: ConnectionState;
}) {
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [session, setSession] = useState<PersistedClientSession | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [authView, setAuthView] = useState<"login" | "register" | "recovery">("login");
  const [onboardingContext, setOnboardingContext] = useState<OnboardingContext | null>(null);
  const [startPhoneVerification, setStartPhoneVerification] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const stored = await loadSession();
        if (stored === null) return;
        if (stored.apiBaseUrl !== apiBaseUrl.replace(/\/$/, "")) {
          await clearSession();
          return;
        }
        if (connectionState !== "online") {
          setSession(stored);
          return;
        }
        try {
          const refreshed = await refreshSession(stored);
          await saveSession(refreshed);
          setSession(refreshed);
        } catch (error) {
          if (error instanceof AuthApiError && error.status === 401) await clearSession();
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
      void refreshSession(session)
        .then(async (refreshed) => {
          await saveSession(refreshed);
          setSession(refreshed);
        })
        .catch(async (error: unknown) => {
          if (error instanceof AuthApiError && error.status === 401) {
            await clearSession();
            setSession(null);
          } else {
            setSession((current) => (current === null ? null : { ...current }));
          }
        });
    }, delay);
    return () => {
      clearTimeout(timeout);
    };
  }, [connectionState, session]);

  const authenticated = async (authenticatedSession: PersistedClientSession) => {
    await saveSession(authenticatedSession);
    setSession(authenticatedSession);
  };

  const signOut = async () => {
    const current = session;
    await clearSession();
    setSession(null);
    if (current !== null)
      await logout(current).catch(() => {
        // Local tokens are already erased; remote revocation can expire server-side.
      });
  };

  let content;
  if (restoring) content = <SplashScreen />;
  else if (!onboardingComplete)
    content = (
      <OnboardingScreen
        onContinue={(context) => {
          setOnboardingContext(context);
          setOnboardingComplete(true);
          setAuthView("register");
        }}
        onLogin={() => {
          setOnboardingComplete(true);
          setAuthView("login");
        }}
      />
    );
  else if (apiBaseUrl.length === 0)
    content = <ContentState message="L’URL de l’API Mansa n’est pas configurée." state="error" />;
  else if (session === null)
    content =
      authView === "recovery" ? (
        <PasswordRecoveryScreen apiBaseUrl={apiBaseUrl} onLogin={() => { setAuthView("login"); }} />
      ) : authView === "register" ? (
        <RegisterScreen
          apiBaseUrl={apiBaseUrl}
          onboarding={onboardingContext}
          environment={environment}
          onAuthenticated={async (createdSession) => {
            setStartPhoneVerification(true);
            await authenticated(createdSession);
          }}
          onEditContext={() => {
            setOnboardingComplete(false);
          }}
          onLogin={() => {
            setAuthView("login");
          }}
        />
      ) : (
        <LoginScreen
          apiBaseUrl={apiBaseUrl}
          onAuthenticated={authenticated}
          onRegister={() => {
            if (onboardingContext === null) setOnboardingComplete(false);
            setAuthView("register");
          }}
          onRecover={() => { setAuthView("recovery"); }}
        />
      );
  else
    content = (
      <MainNavigation
        connectionState={connectionState}
        onLogout={signOut}
        session={session}
        startPhoneVerification={startPhoneVerification}
      />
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
