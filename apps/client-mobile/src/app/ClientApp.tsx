import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import * as LocalAuthentication from "expo-local-authentication";
import { usePreventScreenCapture } from "expo-screen-capture";
import { AppState, Linking, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ConnectionBanner } from "../components/ConnectionBanner";
import { MainNavigation } from "../navigation/MainNavigation";
import { parsePersonalTransferLink, type SharedRecipientEntry } from "../api/personal-transfer-link";
import { OnboardingScreen, type OnboardingContext } from "../screens/OnboardingScreen";
import { colors } from "../theme/tokens";
import type { PersistedClientSession } from "../api/client-session";
import type { ConnectionState } from "../utils/connectivity";
import { logout, refreshSession } from "../api/auth";
import { clearSession, loadSession, saveSession } from "../api/session-storage";
import { ContentState } from "../components/ContentState";
import { ActionButton } from "../components/ActionButton";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import { ClientMotionPreferencesProvider } from "../components/ClientMotionPreferences";
import { LoginScreen } from "../screens/LoginScreen";
import { RegisterScreen } from "../screens/RegisterScreen";
import { PasswordRecoveryScreen } from "../screens/PasswordRecoveryScreen";
import { SplashScreen } from "../screens/SplashScreen";
import { createSessionLifecycle } from "../services/session-lifecycle";
import { checkLocalUnlock, shouldLockClient } from "../services/local-unlock";
import {
  parseIncomingPaymentRequestUrl,
  type SharedRequestEntry,
} from "../api/payment-request-link";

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
  const [appLocked, setAppLocked] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const unlockInFlight = useRef(false);
  const lockVersion = useRef(0);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [sharedRequest, setSharedRequest] = useState<SharedRequestEntry | null>(null);
  const [sharedRecipient, setSharedRecipient] = useState<SharedRecipientEntry | null>(null);
  const sharedRequestSequence = useRef(0);
  const consumeSharedRequest = useCallback((id: number) => {
    setSharedRequest((current) => (current?.id === id ? null : current));
  }, []);
  const consumeSharedRecipient = useCallback((id: number) => {
    setSharedRecipient(current => current?.id === id ? null : current);
  }, []);

  useEffect(() => {
    let active = true;
    let receivedLiveLink = false;
    const enqueue = (url: string) => {
      if (!active) return;
      const reference = parseIncomingPaymentRequestUrl(url);
      const handle = reference === null ? parsePersonalTransferLink(url) : null;
      if (reference === null && handle === null) return;
      receivedLiveLink = true;
      const id = ++sharedRequestSequence.current;
      if (reference !== null) {
        setSharedRecipient(null);
        setSharedRequest({ id, reference });
      } else if (handle !== null) {
        setSharedRequest(null);
        setSharedRecipient({ id, handle });
      }
    };
    const subscription = Linking.addEventListener("url", ({ url }) => {
      enqueue(url);
    });
    void Linking.getInitialURL()
      .then((url) => {
        if (url !== null && !receivedLiveLink) enqueue(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  const [lifecycle] = useState(() =>
    createSessionLifecycle(
      {
        load: loadSession,
        save: saveSession,
        clear: clearSession,
        renew: refreshSession,
        revoke: logout,
      },
      (next) => {
        if (next !== null) setOnboardingComplete(true);
        setSession(next);
      },
    ),
  );

  useEffect(() => {
    let current = true;
    setRestoring(true);
    setSession(null);
    void lifecycle
      .restore(apiBaseUrl)
      .catch(() => {
        if (current) setSessionError("La session enregistrée est inaccessible sur cet appareil.");
      })
      .finally(() => {
        if (current) setRestoring(false);
      });
    return () => {
      current = false;
      lifecycle.invalidate();
    };
  }, [apiBaseUrl, lifecycle]);

  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let current = true;
    let timeout: ReturnType<typeof setTimeout>;
    const renew = () => {
      void lifecycle.renew(session).catch(() => {
        if (!current) return;
        setSessionError("Impossible de renouveler la session. Nouvelle tentative dans un instant.");
        timeout = setTimeout(renew, 30_000);
      });
    };
    setSessionError(null);
    const delay = Math.max(
      0,
      Math.min(2_147_483_647, Date.parse(session.accessTokenExpiresAt) - Date.now() - 60_000),
    );
    timeout = setTimeout(renew, delay);
    return () => {
      current = false;
      clearTimeout(timeout);
    };
  }, [connectionState, lifecycle, session]);

  useEffect(() => {
    if (session === null) {
      setAppLocked(false);
      return;
    }
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (shouldLockClient(nextState)) {
        lockVersion.current += 1;
        setAppLocked(true);
      }
    });
    return () => {
      subscription.remove();
    };
  }, [session]);

  const authenticated = async (authenticatedSession: PersistedClientSession) => {
    await lifecycle.install(authenticatedSession);
  };

  const signOut = async () => {
    lockVersion.current += 1;
    setStartPhoneVerification(false);
    setSharedRequest(null);
    setSharedRecipient(null);
    setAuthView("login");
    setOnboardingComplete(true);
    setSessionError(null);
    setSignOutFailed(false);
    try {
      await lifecycle.signOut();
    } catch {
      setSignOutFailed(true);
      setSessionError(
        "Impossible d’effacer la session enregistrée. Réessayez de vous déconnecter.",
      );
    }
  };

  const unlock = async () => {
    if (unlockInFlight.current) return;
    unlockInFlight.current = true;
    const version = lockVersion.current;
    setUnlocking(true);
    setUnlockError(null);
    const result = await checkLocalUnlock({
      hasHardwareAsync: LocalAuthentication.hasHardwareAsync,
      isEnrolledAsync: LocalAuthentication.isEnrolledAsync,
      authenticateAsync: () =>
        LocalAuthentication.authenticateAsync({
          cancelLabel: "Annuler",
          promptMessage: "Déverrouiller Mansa",
        }),
    });
    unlockInFlight.current = false;
    setUnlocking(false);
    if (lockVersion.current !== version) return;
    if (result === "unlocked") setAppLocked(false);
    else if (result === "unavailable")
      setUnlockError("La biométrie n’est pas disponible. Vous pouvez vous reconnecter.");
    else setUnlockError("Le déverrouillage n’a pas été confirmé.");
  };

  let content;
  if (restoring) content = <SplashScreen />;
  else if (!onboardingComplete && session === null)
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
  else if (signOutFailed)
    content = (
      <ActionButton
        accessibilityHint="Réessaie d’effacer la session locale"
        onPress={() => void signOut()}
      >
        Réessayer la déconnexion
      </ActionButton>
    );
  else if (session === null)
    content =
      authView === "recovery" ? (
        <PasswordRecoveryScreen
          apiBaseUrl={apiBaseUrl}
          onLogin={() => {
            setAuthView("login");
          }}
        />
      ) : authView === "register" ? (
        <RegisterScreen
          apiBaseUrl={apiBaseUrl}
          onboarding={onboardingContext}
          environment={environment}
          onAuthenticated={async (createdSession) => {
            await authenticated(createdSession);
            setStartPhoneVerification(true);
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
          onRecover={() => {
            setAuthView("recovery");
          }}
        />
      );
  else if (appLocked)
    content = (
      <View style={styles.lockScreen}>
        <Text accessibilityRole="header" style={styles.lockTitle}>
          Mansa est verrouillée
        </Text>
        <Text style={styles.lockBody}>
          Déverrouillez avec la biométrie de cet appareil pour reprendre votre session.
        </Text>
        <Text accessibilityLiveRegion="polite" style={styles.lockError}>
          {unlockError}
        </Text>
        <Text
          accessibilityRole="button"
          accessibilityState={{ disabled: unlocking }}
          onPress={() => void unlock()}
          style={styles.unlockButton}
        >
          {unlocking ? "Vérification…" : "Déverrouiller"}
        </Text>
        <Text accessibilityRole="button" onPress={() => void signOut()} style={styles.signOutLink}>
          Se connecter à nouveau
        </Text>
      </View>
    );
  else
    content = (
      <MainNavigation
        connectionState={connectionState}
        onLogout={signOut}
        sharedRequest={sharedRequest}
        sharedRecipient={sharedRecipient}
        onConsumeSharedRecipient={consumeSharedRecipient}
        onConsumeSharedRequest={consumeSharedRequest}
        session={session}
        startPhoneVerification={startPhoneVerification}
      />
    );

  return (
    <SafeAreaProvider>
      <ClientMotionPreferencesProvider>
        <SafeAreaView style={styles.safeArea}>
          {session === null ? null : <AuthenticatedScreenCaptureGuard />}
          <StatusBar style="light" />
          <ConnectionBanner state={connectionState} />
          {sessionError === null ? null : <ContentState message={sessionError} state="error" />}
          <ClientMotionFrame
            enabled={!restoring && session === null && !signOutFailed}
            kind="entry"
            route={
              restoring
                ? "restore"
                : session !== null
                  ? "session"
                  : onboardingComplete
                    ? authView
                    : "onboarding"
            }
          >
            {content}
          </ClientMotionFrame>
        </SafeAreaView>
      </ClientMotionPreferencesProvider>
    </SafeAreaProvider>
  );
}

function AuthenticatedScreenCaptureGuard() {
  usePreventScreenCapture("mansa-authenticated");
  return null;
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  lockScreen: { alignItems: "center", flex: 1, gap: 18, justifyContent: "center", padding: 24 },
  lockTitle: { color: colors.text, fontSize: 28, fontWeight: "800" },
  lockBody: { color: colors.textMuted, fontSize: 16, lineHeight: 24, textAlign: "center" },
  lockError: { color: colors.danger, fontSize: 14, textAlign: "center" },
  unlockButton: {
    backgroundColor: colors.primary,
    borderRadius: 18,
    color: colors.primaryText,
    fontWeight: "800",
    overflow: "hidden",
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  signOutLink: { color: colors.textMuted, fontWeight: "700", padding: 12 },
});
