import { useEffect, useRef, useState } from "react";
import type { SharedRequestEntry } from "../api/payment-request-link";
import { Alert, StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { HomeScreen } from "../screens/HomeScreen";
import { HomeAnalysisScreen, type HomeMapReturn } from "../screens/HomeAnalysisScreen";
import { PaymentsScreen } from "../screens/PaymentsScreen";
import type { PaymentView } from "../screens/PaymentsScreen";
import type { SharedRecipientEntry } from "../api/personal-transfer-link";
import { NotificationsScreen } from "../screens/NotificationsScreen";
import { SessionScreen } from "../screens/SessionScreen";
import { SecurityCenterScreen } from "../screens/SecurityCenterScreen";
import { KycScreen } from "../screens/KycScreen";
import type { ClientKycStatus } from "../api/profile";
import type { ClientProfile } from "../api/profile";
import { getClientProfileOverview } from "../api/profile";
import { ProfileEditorScreen } from "../screens/ProfileEditorScreen";
import { PrivacyRequestsScreen } from "../screens/PrivacyRequestsScreen";
import { FinancialDocumentsScreen } from "../screens/FinancialDocumentsScreen";
import { AddressesScreen } from "../screens/AddressesScreen";
import { SubscriptionBillingProfileScreen } from "../screens/SubscriptionBillingProfileScreen";
import { NotificationPreferencesScreen } from "../screens/NotificationPreferencesScreen";
import { SupportScreen } from "../screens/SupportScreen";
import { FinanceScreen } from "../screens/FinanceScreen";
import type { FinanceView } from "../screens/FinanceScreen";
import { ActivityScreen } from "../screens/ActivityScreen";
import { ContactVerificationScreen } from "../screens/ContactVerificationScreen";
import { MansaPlusScreen } from "../screens/MansaPlusScreen";
import { isMansaPlusJourney, MansaPlusJourneyScreen } from "../screens/MansaPlusJourneyScreen";
import { LoyaltyScreen } from "../screens/LoyaltyScreen";
import { LoyaltyProgramsScreen } from "../screens/LoyaltyProgramsScreen";
import { ServicesScreen } from "../screens/ServicesScreen";
import { CardsScreen } from "../screens/CardsScreen";
import {
  ClientGlobalSearchScreen,
  type ClientSearchDestination,
} from "../screens/ClientGlobalSearchScreen";
import { MyServicesScreen } from "../screens/MyServicesScreen";
import { CashNetworkScreen } from "../screens/CashNetworkScreen";
import { ClientSpaceHeader } from "../components/ClientSpaceHeader";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import { HomeAppearanceEditor } from "../components/HomeAppearanceEditor";
import { loadHomeAppearance, pickHomePhoto, saveHomeAppearance } from "../services/home-appearance-device";
import { defaultHomeAppearance, type HomeAppearance } from "../theme/home-appearance";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { JiniPullShell } from "../components/JiniPullShell";
import type { ClientRuntime } from "../api/client-session";
import type { JiniClientRoute } from "../api/jini";
import type { MansaPlusDestination } from "../api/mansa-plus";
import type { ServicesDestination } from "../api/services";
import type { WalletHistoryEntry } from "../api/wallet";
import type { TransactionSupportDraft } from "../utils/transaction-support";
import {
  clientSpaceThemes,
  colors,
  radius,
  spacing,
  type ClientSpaceVisualKey,
} from "../theme/tokens";

const tabDefinitions = [
  { icon: "home", label: "Accueil", space: "home" },
  { icon: "transfer", label: "Virements", space: "transfers" },
  { icon: "finance", label: "Finances", space: "finance" },
  { icon: "plus", label: "Mansa+", space: "plus" },
  { icon: "services", label: "Services", space: "services" },
] as const satisfies readonly {
  icon: MansaIconName;
  label: string;
  space: ClientSpaceVisualKey;
}[];
const tabs = tabDefinitions.map(({ label }) => label);
type Tab = (typeof tabs)[number];
type ViewName =
  | Tab
  | "Profil"
  | "SecurityCenter"
  | "Notifications"
  | "NotificationPreferences"
  | "KYC"
  | "EditProfile"
  | "Privacy"
  | "Documents"
  | "Addresses"
  | "BillingProfile"
  | "Support"
  | "Activity"
  | "ContactVerification"
  | "Search"
  | "Cartes"
  | "MansaPoints"
  | "LoyaltyPrograms"
  | "MesServices"
  | "CashNetwork"
  | "HomeAnalysis"
  | "FinanceAnalysis";

type JiniDestination = "Activity" | "Support" | "Virements" | "Finances" | "Mansa+" | "Services";

function isPrimaryTab(value: ViewName): value is Tab {
  return tabs.includes(value as Tab);
}

function jiniRouteForView(value: ViewName): JiniClientRoute | null {
  if (value === "Accueil") return "HOME";
  if (value === "Virements") return "PAYMENTS";
  if (value === "Finances") return "FINANCES";
  if (value === "Mansa+") return "MANSA_PLUS";
  if (value === "Services") return "SERVICES";
  if (value === "Activity") return "ACTIVITY";
  return null;
}

function visualKeyForTab(tab: Tab): ClientSpaceVisualKey {
  return tabDefinitions.find(({ label }) => label === tab)?.space ?? "home";
}

function profileInitials(profile: ClientProfile | null): string | undefined {
  if (profile === null) return undefined;
  const initials = `${profile.firstName.slice(0, 1)}${profile.lastName.slice(0, 1)}`.trim();
  return initials.length > 0 ? initials.toLocaleUpperCase("fr-FR") : undefined;
}

export function MainNavigation({
  sharedRequest,
  sharedRecipient,
  onConsumeSharedRecipient,
  onConsumeSharedRequest,
  ...runtime
}: ClientRuntime & {
  onLogout: () => Promise<void>;
  startPhoneVerification?: boolean;
  sharedRequest?: SharedRequestEntry | null;
  sharedRecipient?: SharedRecipientEntry | null;
  onConsumeSharedRecipient?: (id: number) => void;
  onConsumeSharedRequest?: (id: number) => void;
}) {
  const [active, setActive] = useState<ViewName>(
    runtime.startPhoneVerification ? "ContactVerification" : "Accueil",
  );
  const [activityEntryId, setActivityEntryId] = useState<string | null>(null);
  const [activityAnalysisMap, setActivityAnalysisMap] = useState<HomeMapReturn | null>(null);
  const [activityExpenseFocus, setActivityExpenseFocus] = useState<string | null>(null);
  const [activityExpenseFlow, setActivityExpenseFlow] = useState<{ request: string | null } | null>(
    null,
  );
  const [supportDraft, setSupportDraft] = useState<TransactionSupportDraft | null>(null);
  const [supportReturnTo, setSupportReturnTo] = useState<"Activity" | "Profil">("Profil");
  const [transferView, setTransferView] = useState<PaymentView>("Aperçu");
  const [linkedRecipient, setLinkedRecipient] = useState<string | null>(null);
  useEffect(() => {
    if (!sharedRecipient || active === "ContactVerification") return;
    setLinkedRecipient(sharedRecipient.handle);
    setTransferView("Envoyer");
    setTransferViewRequestKey(current => current + 1);
    setActive("Virements");
    onConsumeSharedRecipient?.(sharedRecipient.id);
  }, [active, sharedRecipient, onConsumeSharedRecipient]);
  const [notificationRequestReference, setNotificationRequestReference] = useState<string | null>(
    null,
  );
  const [transferViewRequestKey, setTransferViewRequestKey] = useState(0);
  const routedSharedRequest = useRef<number | null>(null);
  useEffect(() => {
    if (
      sharedRequest == null ||
      active === "ContactVerification" ||
      routedSharedRequest.current === sharedRequest.id
    )
      return;
    routedSharedRequest.current = sharedRequest.id;
    setNotificationRequestReference(null);
    setTransferView("Demander");
    setTransferViewRequestKey((current) => current + 1);
    setActive("Virements");
  }, [active, sharedRequest]);
  const [transferQuickSheetRequestKey, setTransferQuickSheetRequestKey] = useState(0);
  const [financeView, setFinanceView] = useState<FinanceView>("Aperçu");
  const [financeViewRequestKey, setFinanceViewRequestKey] = useState(0);
  const [expenseShareSource, setExpenseShareSource] = useState<WalletHistoryEntry | null>(null);
  const [kycStatus, setKycStatus] = useState<ClientKycStatus | null>(null);
  const [clientProfile, setClientProfile] = useState<ClientProfile | null>(null);
  const [searchReturnTo, setSearchReturnTo] = useState<Tab>("Accueil");
  const [featureReturnTo, setFeatureReturnTo] = useState<Tab>("Accueil");
  const [initialCardId, setInitialCardId] = useState<string | null>(null);
  const [cashReturnTo, setCashReturnTo] = useState<Tab | "Search">("Services");
  const [mansaPlusJourney, setMansaPlusJourney] = useState<MansaPlusDestination | null>(null);
  const [appearance, setAppearance] = useState<{ scope: string; value: HomeAppearance } | null>(
    null,
  );
  const [appearanceEditor, setAppearanceEditor] = useState<string | null>(null);
  const apiBaseUrl = runtime.session?.apiBaseUrl;
  const payerWalletId = runtime.session?.payerWalletId;
  const appearanceScope = JSON.stringify([apiBaseUrl, payerWalletId]);
  const [avatar, setAvatar] = useState<{ scope: string; uri: string } | null>(null);
  const choosingAvatar = useRef(false);
  const avatarRevision = useRef(0);
  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    const revision = avatarRevision.current;
    void loadHomeAppearance({ apiBaseUrl, payerWalletId }, "profile").then(value => {
      if (active && avatarRevision.current === revision)
        setAvatar(value.kind === "photo" ? { scope: appearanceScope, uri: value.uri } : null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [apiBaseUrl, appearanceScope, payerWalletId]);
  const addAvatar = async () => {
    if (apiBaseUrl === undefined || payerWalletId === undefined || choosingAvatar.current) return;
    choosingAvatar.current = true;
    let picked: Awaited<ReturnType<typeof pickHomePhoto>> = null;
    try {
      picked = await pickHomePhoto();
      if (picked === null) return;
      const saved = await saveHomeAppearance({ apiBaseUrl, payerWalletId }, picked.appearance, "profile");
      if (saved.kind === "photo") {
        avatarRevision.current++;
        setAvatar({ scope: appearanceScope, uri: saved.uri });
      }
    } catch {
      Alert.alert("Photo non enregistrée", "Choisissez une image JPEG ou PNG de 8 Mo maximum.");
    } finally {
      picked?.dispose();
      choosingAvatar.current = false;
    }
  };
  const homeAppearance =
    appearance?.scope === appearanceScope ? appearance.value : defaultHomeAppearance;
  const openAppearance = () => {
    setAppearanceEditor(appearanceScope);
  };

  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let current = true;
    void loadHomeAppearance({ apiBaseUrl, payerWalletId })
      .then((value) => {
        if (current)
          setAppearance((saved) =>
            saved?.scope === appearanceScope ? saved : { scope: appearanceScope, value },
          );
      })
      .catch(() => {
        if (current) setAppearance({ scope: appearanceScope, value: defaultHomeAppearance });
      });
    return () => {
      current = false;
    };
  }, [apiBaseUrl, appearanceScope, payerWalletId]);

  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    void getClientProfileOverview(runtime.session)
      .then((overview) => {
        if (!cancelled) setClientProfile(overview.profile);
      })
      .catch(() => {
        // The navigation stays usable when the optional profile header cannot refresh.
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session]);

  const openTransferView = (view: PaymentView) => {
    setLinkedRecipient(null);
    setNotificationRequestReference(null);
    setActivityExpenseFlow(null);
    setTransferView(view);
    setTransferViewRequestKey((current) => current + 1);
    setActive("Virements");
  };

  const openActivity = (entryId: string | null = null, expenseReference: string | null = null) => {
    setActivityAnalysisMap(null);
    setActivityEntryId(entryId);
    setActivityExpenseFocus(expenseReference);
    setActivityExpenseFlow(null);
    setActive("Activity");
  };

  const openFinanceView = (view: FinanceView) => {
    setFinanceView(view);
    setFinanceViewRequestKey((current) => current + 1);
    setActive(view === "Analyse" ? "FinanceAnalysis" : "Finances");
  };

  const openFeature = (view: "Cartes" | "MansaPoints" | "MesServices", returnTo: Tab) => {
    setInitialCardId(null);
    setFeatureReturnTo(returnTo);
    setActive(view);
  };

  const openSearch = (returnTo: Tab) => {
    setSearchReturnTo(returnTo);
    setActive("Search");
  };

  const openCashNetwork = (returnTo: Tab | "Search") => {
    setCashReturnTo(returnTo);
    setActive("CashNetwork");
  };

  const openSupport = (returnTo: "Activity" | "Profil" = "Profil") => {
    setSupportDraft(null);
    setSupportReturnTo(returnTo);
    setActive("Support");
  };

  const handleSearchNavigate = (destination: ClientSearchDestination) => {
    if (tabs.includes(destination as Tab)) {
      if (destination === "Virements") openTransferView("Envoyer");
      else if (destination === "Finances") openFinanceView("Aperçu");
      else if (
        destination === "Accueil" ||
        destination === "Mansa+" ||
        destination === "Services"
      ) {
        setActive(destination);
      }
      return;
    }
    if (destination === "Activity") {
      openActivity();
      return;
    }
    if (destination === "Marchés") {
      openFinanceView("Marchés");
      return;
    }
    if (destination === "CashNetwork") {
      openCashNetwork("Search");
      return;
    }
    if (destination === "Support") {
      openSupport();
      return;
    }
    setActive(destination);
  };

  const handleJiniNavigate = (destination: JiniDestination) => {
    if (destination === "Activity") {
      openActivity();
      return;
    }
    if (destination === "Support") {
      openSupport(active === "Activity" ? "Activity" : "Profil");
      return;
    }
    if (destination === "Virements") {
      openTransferView("Envoyer");
      return;
    }
    if (destination === "Finances") {
      openFinanceView("Aperçu");
      return;
    }
    setActive(destination);
  };

  const handleMansaPlusNavigate = (destination: MansaPlusDestination) => {
    if (destination === "ACTIVITY") {
      openActivity();
      return;
    }
    if (destination === "CASH_NETWORK") {
      openCashNetwork("Mansa+");
      return;
    }
    if (destination === "SUPPORT") {
      openSupport();
      return;
    }
    if (isMansaPlusJourney(destination)) {
      setMansaPlusJourney(destination);
      return;
    }
    setActive("Mansa+");
  };

  const handleServicesNavigate = (destination: ServicesDestination) => {
    if (destination === "ACTIVITY") {
      openActivity();
      return;
    }
    if (destination === "CASH_NETWORK") {
      openCashNetwork("Services");
      return;
    }
    if (destination === "SUPPORT") {
      openSupport();
      return;
    }
    setActive("Services");
  };

  const headerProfileInitials = profileInitials(clientProfile);
  const header =
    isPrimaryTab(active) && mansaPlusJourney === null ? (
      <ClientSpaceHeader
        {...(headerProfileInitials === undefined ? {} : { profileInitials: headerProfileInitials })}
        {...(avatar?.scope === appearanceScope ? { profilePhoto: avatar.uri } : {})}
        {...(runtime.session === null ? {} : { onAddProfilePhoto: () => void addAvatar() })}
        onOpenProfile={() => {
          setActive("Profil");
        }}
        onOpenSearch={() => {
          openSearch(active);
        }}
        primaryAction={
          active === "Accueil"
            ? {
                accessibilityLabel: "Ouvrir mon analyse personnelle",
                icon: "activity",
                onPress: () => {
                  setActive("HomeAnalysis");
                },
              }
            : active === "Virements"
              ? {
                  accessibilityLabel: "Ouvrir les virements planifiés",
                  icon: "calendar",
                  onPress: () => {
                    openTransferView("Planifiés");
                  },
                }
              : active === "Finances"
                ? {
                    accessibilityLabel: "Ouvrir l’analyse financière",
                    icon: "activity",
                    onPress: () => {
                      openFinanceView("Analyse");
                    },
                  }
                : active === "Mansa+"
                  ? {
                      accessibilityLabel: "Ouvrir Mansa Points",
                      icon: "plus",
                      onPress: () => {
                        openFeature("MansaPoints", "Mansa+");
                      },
                    }
                  : {
                      accessibilityLabel: "Ouvrir mes services",
                      icon: "services",
                      onPress: () => {
                        openFeature("MesServices", "Services");
                      },
                    }
        }
        secondaryAction={
          active === "Virements"
            ? {
                accessibilityLabel: "Caméra · Payer ou recevoir par QR",
                icon: "camera",
                onPress: () => {
                  setTransferQuickSheetRequestKey((current) => current + 1);
                },
              }
            : active === "Finances"
              ? {
                  accessibilityLabel: "Ouvrir les marchés",
                  icon: "globe",
                  onPress: () => {
                    openFinanceView("Marchés");
                  },
                }
              : {
                  accessibilityLabel: "Ouvrir les cartes Mansa",
                  icon: "cards",
                  onPress: () => {
                    openFeature("Cartes", active);
                  },
                }
        }
        space={visualKeyForTab(active)}
      />
    ) : null;

  return (
    <JiniPullShell {...runtime} onNavigate={handleJiniNavigate} route={jiniRouteForView(active)}>
      <View style={styles.container}>
        {header}
        <ClientMotionFrame
          kind={isPrimaryTab(active) && mansaPlusJourney === null ? "space" : "detail"}
          route={mansaPlusJourney === null ? active : `${active}:${mansaPlusJourney}`}
        >
          {active === "Accueil" ? (
            <HomeScreen
              {...runtime}
              key={appearanceScope}
              appearance={homeAppearance}
              onOpenFunding={() => openCashNetwork("Accueil")}
              onOpenScheduled={() => openTransferView("Planifiés")}
              onOpenIdentity={(status) => { setKycStatus(status); setActive("KYC"); }}
              onCustomize={openAppearance}
              onOpenHistory={() => {
                openFinanceView("Wallet");
              }}
              onOpenCards={() => {
                openFeature("Cartes", "Accueil");
              }}
              onOpenCard={(id) => {
                openFeature("Cartes", "Accueil");
                setInitialCardId(id);
              }}
              onOpenDocuments={() => {
                setActive("Documents");
              }}
              onOpenFinance={(view) => {
                openFinanceView(view);
              }}
              onOpenMansaPlus={() => {
                setActive("Mansa+");
              }}
              onOpenMarketplace={() => {
                setActive("Mansa+");
                setMansaPlusJourney("PARTNERS");
              }}
              onOpenActivity={(entryId) => {
                openActivity(entryId ?? null);
              }}
              onOpenPayment={() => {
                openTransferView("Payer");
              }}
              onOpenTransfer={() => {
                openTransferView("Envoyer");
              }}
              onOpenServices={() => {
                setActive("Services");
              }}
              onOpenRequest={() => {
                openTransferView("Demander");
              }}
            />
          ) : active === "Virements" ? (
            <PaymentsScreen
              {...runtime}
              expenseShareSource={expenseShareSource}
              initialView={transferView}
              initialTransferRecipient={linkedRecipient}
              notificationRequestReference={notificationRequestReference}
              onClearNotificationRequest={() => {
                setNotificationRequestReference(null);
              }}
              activityExpenseRequest={activityExpenseFlow?.request ?? null}
              {...(activityExpenseFlow === null
                ? {}
                : {
                    onConsumeActivityExpenseRequest: () => {
                      setActivityExpenseFlow({ request: null });
                    },
                    onReturnToExpenseActivity: () => {
                      openActivity(null, activityExpenseFocus);
                    },
                  })}
              mode="transfer"
              sharedRequest={sharedRequest ?? null}
              {...(onConsumeSharedRequest === undefined ? {} : { onConsumeSharedRequest })}
              onClearExpenseShareSource={() => {
                setExpenseShareSource(null);
              }}
              quickSheetRequestKey={transferQuickSheetRequestKey}
              viewRequestKey={transferViewRequestKey}
            />
          ) : active === "Finances" || active === "FinanceAnalysis" ? (
            <FinanceScreen
              key={active}
              {...runtime}
              initialView={financeView}
              viewRequestKey={financeViewRequestKey}
              onNavigate={openFinanceView}
            />
          ) : active === "Activity" ? (
            <ActivityScreen
              {...runtime}
              initialEntryId={activityEntryId}
              expenseFocusReference={activityExpenseFocus}
              onBack={() => {
                setActivityEntryId(null);
                setActivityExpenseFocus(null);
                setActive(activityAnalysisMap === null ? "Accueil" : "HomeAnalysis");
              }}
              onOpenSupport={(draft) => {
                setSupportDraft(draft);
                setSupportReturnTo("Activity");
                setActive("Support");
              }}
              onOpenExpenseRequest={(reference) => {
                openTransferView("Demander");
                setActivityExpenseFlow({ request: reference });
              }}
              onSplitExpense={(entry) => {
                setExpenseShareSource(entry);
                openTransferView("Dépenses");
              }}
            />
          ) : active === "HomeAnalysis" ? (
            <HomeAnalysisScreen
              {...runtime}
              initialMap={activityAnalysisMap}
              onOpenFinance={() => openFinanceView("Analyse")}
              onOpenHistory={(entryId) => openActivity(entryId)}
              onOpenShare={(reference) => openActivity(null, reference)}
              onOpenActivity={(entryId, map) => {
                openActivity(entryId);
                setActivityAnalysisMap(map);
              }}
              onBack={() => {
                setActivityAnalysisMap(null);
                setActive("Accueil");
              }}
            />
          ) : mansaPlusJourney !== null ? (
            <MansaPlusJourneyScreen
              key={JSON.stringify([mansaPlusJourney, appearanceScope])}
              {...runtime}
              destination={mansaPlusJourney}
              onBack={() => {
                setMansaPlusJourney(null);
                setActive("Mansa+");
              }}
            />
          ) : active === "Mansa+" ? (
            <MansaPlusScreen {...runtime} onNavigate={handleMansaPlusNavigate} />
          ) : active === "Services" ? (
            <ServicesScreen {...runtime} onNavigate={handleServicesNavigate} />
          ) : active === "Search" ? (
            <ClientGlobalSearchScreen
              onBack={() => {
                setActive(searchReturnTo);
              }}
              onNavigate={handleSearchNavigate}
              space={visualKeyForTab(searchReturnTo)}
            />
          ) : active === "CashNetwork" ? (
            <CashNetworkScreen
              initialMode={cashReturnTo === "Accueil" ? "DEPOSIT" : "WITHDRAWAL"}
              {...runtime}
              onBack={() => {
                setActive(cashReturnTo);
              }}
              onOpenActivity={() => {
                openActivity();
              }}
              onOpenSupport={() => {
                openSupport();
              }}
            />
          ) : active === "Cartes" ? (
            <CardsScreen
              {...runtime}
              onBack={() => {
                setActive(featureReturnTo);
              }}
              initialCardId={initialCardId}
            />
          ) : active === "MansaPoints" ? (
            <LoyaltyScreen
              {...runtime}
              onBack={() => {
                setActive("Mansa+");
              }}
              onOpenPrograms={() => {
                setActive("LoyaltyPrograms");
              }}
            />
          ) : active === "LoyaltyPrograms" ? (
            <LoyaltyProgramsScreen
              {...runtime}
              onBack={() => {
                setActive("MansaPoints");
              }}
            />
          ) : active === "MesServices" ? (
            <MyServicesScreen
              {...runtime}
              onBack={() => {
                setActive("Services");
              }}
              onExplore={() => {
                setActive("Services");
              }}
            />
          ) : active === "Profil" ? (
            <SessionScreen
              {...runtime}
              onOpenHomeAppearance={openAppearance}
              onOpenKyc={(status) => {
                setKycStatus(status);
                setActive("KYC");
              }}
              onOpenProfile={(profile) => {
                setClientProfile(profile);
                setActive("EditProfile");
              }}
              onOpenSupport={() => {
                openSupport();
              }}
              onOpenContactVerification={() => {
                setActive("ContactVerification");
              }}
              onOpenSecurityCenter={() => {
                setActive("SecurityCenter");
              }}
              onOpenPrivacy={() => {
                setActive("Privacy");
              }}
              onOpenDocuments={() => {
                setActive("Documents");
              }}
              onOpenAddresses={() => {
                setActive("Addresses");
              }}
              onOpenBillingProfile={() => {
                setActive("BillingProfile");
              }}
              onOpenNotificationPreferences={() => {
                setActive("NotificationPreferences");
              }}
            />
          ) : active === "SecurityCenter" ? (
            <SecurityCenterScreen
              {...runtime}
              onBack={() => {
                setActive("Profil");
              }}
            />
          ) : active === "Privacy" ? (
            <PrivacyRequestsScreen
              {...runtime}
              onBack={() => {
                setActive("Profil");
              }}
            />
          ) : active === "Documents" ? (
            <FinancialDocumentsScreen
              {...runtime}
              onBack={() => {
                setActive("Profil");
              }}
            />
          ) : active === "Addresses" ? (
            <AddressesScreen
              {...runtime}
              onBack={() => {
                setActive("Profil");
              }}
            />
          ) : active === "BillingProfile" ? (
            <SubscriptionBillingProfileScreen
              {...runtime}
              onBack={() => {
                setActive("Profil");
              }}
            />
          ) : active === "EditProfile" ? (
            <ProfileEditorScreen
              {...runtime}
              initialProfile={clientProfile}
              onBack={() => {
                setActive("Profil");
              }}
              onSaved={setClientProfile}
            />
          ) : active === "KYC" ? (
            <KycScreen
              {...runtime}
              initialStatus={kycStatus}
              onBack={() => {
                setActive("Profil");
              }}
              onStatusChanged={setKycStatus}
            />
          ) : active === "ContactVerification" ? (
            <ContactVerificationScreen
              {...runtime}
              onComplete={() => {
                setActive("Accueil");
              }}
            />
          ) : active === "Notifications" ? (
            <NotificationsScreen
              {...runtime}
              onOpenPaymentRequest={(reference) => {
                openTransferView("Demander");
                setNotificationRequestReference(reference);
              }}
              onOpenExpenseActivity={(reference) => {
                openActivity(null, reference);
              }}
              onBack={() => {
                setActive("Accueil");
              }}
              onOpenPreferences={() => {
                setActive("NotificationPreferences");
              }}
            />
          ) : active === "NotificationPreferences" ? (
            <NotificationPreferencesScreen
              {...runtime}
              onBack={() => {
                setActive("Profil");
              }}
            />
          ) : (
            <SupportScreen
              {...runtime}
              backLabel={
                supportReturnTo === "Activity" ? "Retour à l’activité" : "Retour au profil"
              }
              {...(supportDraft === null ? {} : { initialDraft: supportDraft })}
              onBack={() => {
                setSupportDraft(null);
                setActive(supportReturnTo);
              }}
            />
          )}
        </ClientMotionFrame>
        {active === "FinanceAnalysis" ? null : <View accessibilityRole="tablist" style={styles.tabs}>
          {tabDefinitions.map((tab) => {
            const selected = active === tab.label;
            const theme = clientSpaceThemes[tab.space];
            return (
              <MotionPressable
                accessibilityLabel={tab.label}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                containerStyle={styles.tabContainer}
                key={tab.label}
                onPress={() => {
                  setMansaPlusJourney(null);
                  if (tab.label === "Virements") openTransferView("Aperçu");
                  else if (tab.label === "Finances") openFinanceView("Aperçu");
                  else setActive(tab.label);
                }}
                style={[
                  styles.tab,
                  selected ? { backgroundColor: theme.glow, borderColor: colors.border } : null,
                ]}
              >
                <MansaIcon color={selected ? theme.accent : colors.textMuted} name={tab.icon} />
                <Text style={[styles.tabText, selected ? { color: theme.accent } : null]}>
                  {tab.label}
                </Text>
                <View
                  style={[styles.tabIndicator, selected ? { backgroundColor: theme.accent } : null]}
                />
              </MotionPressable>
            );
          })}
        </View>}
      </View>
      {appearanceEditor !== appearanceScope ||
      appearance?.scope !== appearanceScope ||
      runtime.session === null ? null : (
        <HomeAppearanceEditor
          key={appearanceScope}
          initial={homeAppearance}
          session={runtime.session}
          onClose={() => {
            setAppearanceEditor(null);
          }}
          onApply={(value) => {
            setAppearance({ scope: appearanceScope, value });
            setAppearanceEditor(null);
          }}
        />
      )}
    </JiniPullShell>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background, flex: 1 },
  tabs: {
    alignSelf: "stretch",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    elevation: 4,
    flexDirection: "row",
    gap: 3,
    marginBottom: spacing.xs,
    marginHorizontal: spacing.xs,
    minHeight: 66,
    padding: 4,
    shadowColor: "#000000",
    shadowOffset: { height: -8, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
  },
  tab: {
    alignItems: "center",
    alignSelf: "stretch",
    borderColor: "transparent",
    borderRadius: radius.md,
    borderWidth: 1,
    flex: 1,
    gap: 3,
    justifyContent: "center",
    margin: 0,
    paddingHorizontal: 2,
  },
  tabContainer: { flex: 1 },
  tabIndicator: { backgroundColor: "transparent", borderRadius: radius.pill, height: 2, width: 12 },
  tabText: { color: colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 0.1 },
});
