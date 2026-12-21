import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { GlassActionButton, MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import * as Haptics from "expo-haptics";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { clientSpaceThemes, colors } from "../theme/tokens";
import {
  demoBills,
  resolveDemoBill,
  serviceAmbience,
  servicesDemo,
  type DemoBill,
} from "./services-demo";
import type {
  ClientServiceDefinition,
  ServiceCategory,
  ServicesDestination,
} from "../api/services";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import { useClientMotionSettings } from "../components/ClientMotionPreferences";
import {
  loadServicesFavorites,
  saveServicesFavorites,
  servicesFavoritesKey,
} from "../services/services-favorites";
import {
  normalizeServiceQuery,
  serviceShortcuts,
  servicesDesign,
  servicesUniverseOrder,
} from "./services-design";

type Route =
  | {
      kind:
        | "home"
        | "search"
        | "my"
        | "documents"
        | "calendar"
        | "favorites"
        | "notifications"
        | "privacy"
        | "tracking";
    }
  | { kind: "reference"; bill?: DemoBill }
  | { kind: "scan"; purpose?: "bill" | "document" }
  | { kind: "confirmation" | "receipt"; purchase?: DemoBill | "topup" }
  | { kind: "category"; category: ServiceCategory }
  | { kind: "topic"; category: ServiceCategory; title: string; icon: MansaIconName }
  | { kind: "organization"; serviceId: string }
  | { kind: "demoOrganization"; category: ServiceCategory; title: string; icon: MansaIconName }
  | { kind: "document"; title: string }
  | { kind: "authorization"; title: string };

interface Props {
  services: readonly ClientServiceDefinition[];
  message: string | null;
  loading: boolean;
  retry: (() => void) | null;
  onNavigate: (destination: ServicesDestination) => void;
  onOpenDocuments: () => void;
  onOpenNotifications: () => void;
  initialPage?: "home" | "my";
  favoritesScope: string | null;
}

const headings = {
  home: "Services",
  search: "Rechercher",
  my: "Mes services",
  documents: "Mes documents",
  calendar: "Échéances",
  favorites: "Mes favoris",
  notifications: "Notifications",
  privacy: "Autorisations",
  reference: "Saisir une référence",
  scan: "Scanner un document",
  confirmation: "Confirmation",
  receipt: "Reçu numérique",
  tracking: "Suivi du dossier",
} as const;
const docTypes = [
  ["Pièce d’identité", "profile"],
  ["Passeport", "cards"],
  ["Permis de conduire", "qr"],
  ["Carte grise", "ticket"],
  ["Documents scolaires", "home"],
  ["Attestations d’assurance", "shield"],
] as const satisfies readonly (readonly [string, MansaIconName])[];
const privacyTypes = [
  ["Identité MANSA", "Attributs d’identité autorisés", "profile"],
  ["Documents", "Accès aux justificatifs", "cards"],
  ["Historique des accès", "Consulter les données partagées", "activity"],
  ["Autorisations accordées", "Gérer les accès", "shield"],
] as const satisfies readonly (readonly [string, string, MansaIconName])[];
const progress = [
  "Demande enregistrée",
  "Paiement confirmé",
  "Documents vérifiés",
  "Traitement administratif",
  "Document disponible",
] as const;
const samplePurchases = {
  ...demoBills,
  topup: {
    label: "Recharge mobile fictive",
    amount: "2 000 XOF",
    fee: "0 XOF",
    total: "2 000 XOF",
  },
} as const;
const availability = {
  ACTIVE: "Publié",
  DEGRADED: "Service perturbé",
  MAINTENANCE: "Maintenance",
} as const;
const methods: Record<string, string> = {
  SAVED_REFERENCE: "Référence enregistrée",
  SAVED_OBJECT: "Objet enregistré",
  MANUAL_REFERENCE: "Référence manuelle",
  CUSTOMER_NUMBER: "Numéro client",
  CONTRACT_NUMBER: "Numéro de contrat",
  METER_NUMBER: "Numéro de compteur",
  PHONE_NUMBER: "Téléphone",
  PLATE_NUMBER: "Immatriculation",
  VIN: "Numéro VIN",
  REGISTRATION_DOCUMENT_NUMBER: "Carte grise",
  STUDENT_ID: "Matricule étudiant",
  TAXPAYER_ID: "Identifiant fiscal",
  NOTICE_REFERENCE: "Référence d’avis",
  CASE_REFERENCE: "Référence de dossier",
  QR_SCAN: "QR",
  BARCODE_SCAN: "Code-barres",
  NFC_READ: "NFC",
  RFID_READ: "RFID",
  DOCUMENT_SCAN: "Scan de document",
  CAMERA_PLATE_SCAN: "Scan de plaque",
  PROFILE_MANSA: "Profil MANSA",
  CONTACT_PICKER: "Contacts",
  PROVIDER_SEARCH: "Recherche d’organisme",
};

export function ServicesWorkspace({
  services,
  message,
  loading,
  retry,
  onNavigate,
  onOpenDocuments,
  onOpenNotifications,
  initialPage = "home",
  favoritesScope,
}: Props) {
  const [followSystem, setFollowSystem] = useState(false);
  const systemScheme = useColorScheme();
  const light = followSystem && systemScheme === "light";
  const palette = light ? lightPalette : darkPalette;
  const styles = light ? lightStyles : darkStyles;
  const [path, setPath] = useState<readonly Route[]>([{ kind: initialPage }]);
  const route = path.at(-1) ?? { kind: "home" };
  const [demo, setDemo] = useState(false);
  const [query, setQuery] = useState("");
  const [realFavorites, setRealFavorites] = useState<readonly string[]>([]);
  const [demoFavorites, setDemoFavorites] = useState<readonly string[]>([]);
  const [favoriteStorageKey, setFavoriteStorageKey] = useState<string | null>(null);
  const [favoriteStorageError, setFavoriteStorageError] = useState(false);
  const favoriteWrites = useRef(Promise.resolve());
  const favorites = demo ? demoFavorites : realFavorites;
  const [recents, setRecents] = useState<readonly string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "card">("wallet");
  const [savedReceipt, setSavedReceipt] = useState(false);
  const [sharePreview, setSharePreview] = useState(false);
  const [scanReady, setScanReady] = useState(false);
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const reduced = useReducedMotion();
  const preference = useClientMotionSettings()?.preferences;
  const haptics = preference?.vibration === true && !reduced && preference.level !== "reduced";
  const pulse = useRef(new Animated.Value(0)).current;
  const scroll = useRef<ScrollView>(null);
  const feedback = () => {
    if (haptics) void Haptics.selectionAsync().catch(() => undefined);
  };

  const go = (next: Route) => {
    feedback();
    if (next.kind === "scan") setScanReady(false);
    if (next.kind === "reference") setReference("");
    if (next.kind === "search") setQuery("");
    setPath((current) => [...current, next]);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const back = () => {
    setPath((current) => (current.length > 1 ? current.slice(0, -1) : [{ kind: "home" }]));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  useEffect(() => {
    if (!favoritesScope) return;
    let active = true;
    void servicesFavoritesKey(favoritesScope)
      .then(async (key) => {
        const values = await loadServicesFavorites(key);
        if (active) {
          setRealFavorites(values);
          setFavoriteStorageKey(key);
        }
      })
      .catch(() => {
        if (active) setFavoriteStorageError(true);
      });
    return () => {
      active = false;
    };
  }, [favoritesScope]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (path.length <= 1 && route.kind === "home") return false;
      back();
      return true;
    });
    return () => {
      sub.remove();
    };
  }, [path.length, route.kind]);
  useEffect(() => {
    pulse.stopAnimation();
    pulse.setValue(reduced || preference?.level === "reduced" ? 1 : 0);
    if (reduced || preference?.level === "reduced") return;
    const movement = Animated.timing(pulse, {
      toValue: 1,
      duration: route.kind === "scan" ? 950 : 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    movement.start();
    return () => {
      movement.stop();
    };
  }, [pulse, reduced, preference?.level, route.kind, scanReady]);

  const service =
    route.kind === "organization"
      ? services.find((item) => item.serviceId === route.serviceId)
      : undefined;
  const title =
    route.kind === "category"
      ? servicesDesign[route.category].title
      : route.kind === "organization"
        ? (service?.organizationName ?? "Organisme")
        : route.kind === "demoOrganization"
          ? servicesDemo[route.category].organization
          : route.kind === "topic" || route.kind === "document" || route.kind === "authorization"
            ? route.title
            : headings[route.kind];
  const purchase =
    route.kind === "confirmation" || route.kind === "receipt"
      ? (route.purchase ?? "Électricité")
      : "Électricité";
  const samplePurchase = samplePurchases[purchase];
  const searchTerm = normalizeServiceQuery(query);
  const matches = services.filter((item) =>
    normalizeServiceQuery(
      `${item.name} ${item.organizationName} ${item.description} ${servicesDesign[item.category].title}`,
    ).includes(searchTerm),
  );
  const suggestions = serviceShortcuts.filter(([label, category]) =>
    normalizeServiceQuery(`${label} ${servicesDesign[category].title}`).includes(searchTerm),
  );
  const updateFavorites = (next: readonly string[]) => {
    feedback();
    if (demo) {
      setDemoFavorites(next);
      return;
    }
    if (favoritesScope && !favoriteStorageKey && !favoriteStorageError) return;
    setRealFavorites(next);
    if (favoriteStorageKey) {
      favoriteWrites.current = favoriteWrites.current
        .then(() => saveServicesFavorites(favoriteStorageKey, next))
        .catch(() => {
          setFavoriteStorageError(true);
        });
    }
  };
  const toggleFavorite = (key: string) => {
    updateFavorites(
      favorites.includes(key) ? favorites.filter((item) => item !== key) : [...favorites, key],
    );
  };
  const orderedFavorites = favorites.flatMap((label) =>
    serviceShortcuts.filter(([name]) => name === label),
  );
  const remember = (term: string) => {
    if (term.trim())
      setRecents((items) =>
        [term.trim(), ...items.filter((item) => item !== term.trim())].slice(0, 5),
      );
  };
  const toggleDemo = () => {
    feedback();
    setDemo((value) => !value);
    setPath([{ kind: "home" }]);
    setPhone("");
    setReference("");
    setSavedReceipt(false);
    setSharePreview(false);
  };

  function icon(name: MansaIconName, color = palette.accent, size = 21) {
    return <MansaIcon name={name} color={color} size={size} />;
  }
  function row(label: string, detail: string, name: MansaIconName, action: () => void) {
    return (
      <MotionPressable key={label} onPress={action} accessibilityLabel={label} style={styles.row}>
        <View style={styles.iconBox}>{icon(name, palette.text, 18)}</View>
        <View style={styles.copy}>
          <Text style={styles.label}>{label}</Text>
          {detail ? <Text style={styles.muted}>{detail}</Text> : null}
        </View>
        {icon("chevronRight", palette.muted, 16)}
      </MotionPressable>
    );
  }
  function tile(
    label: string,
    detail: string,
    name: MansaIconName,
    action: () => void,
    tone?: string,
  ) {
    return (
      <MotionPressable
        key={label}
        onPress={action}
        accessibilityLabel={label}
        containerStyle={styles.half}
        style={styles.tile}
      >
        <View style={styles.line}>
          {tone ? (
            <View style={[styles.iconBox, { backgroundColor: `${tone}1C` }]}>
              {icon(name, tone, 21)}
            </View>
          ) : (
            icon(name, palette.text, 21)
          )}
          {icon("chevronRight", palette.muted, 14)}
        </View>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </MotionPressable>
    );
  }
  function action(
    label: string,
    onPress: () => void,
    variant: "primary" | "secondary" = "secondary",
    disabled = false,
  ) {
    return (
      <MotionPressable
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={label}
        style={[styles.action, variant === "primary" && styles.primary, disabled && styles.dim]}
      >
        <Text style={[styles.label, variant === "primary" && styles.primaryLabel]}>{label}</Text>
      </MotionPressable>
    );
  }
  function section(label: string, children: ReactNode) {
    return (
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {label}
        </Text>
        {children}
      </View>
    );
  }
  function hero(
    label: string,
    detail: string,
    name: MansaIconName,
    kicker?: string,
    tone = palette.accent,
  ) {
    return (
      <View style={styles.hero}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="serviceHero" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0" stopColor={tone} stopOpacity={0.02} />
                <Stop offset="1" stopColor={tone} stopOpacity={0.17} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#serviceHero)" />
          </Svg>
        </View>
        <View style={styles.copy}>
          {kicker ? <Text style={styles.kicker}>{kicker}</Text> : icon(name, tone)}
          <Text style={styles.heroTitle}>{label}</Text>
          <Text style={styles.body}>{detail}</Text>
        </View>
        {kicker ? (
          <View accessible={false} style={styles.heroArt}>
            {icon(name, tone, 36)}
          </View>
        ) : null}
      </View>
    );
  }
  function empty(label: string, detail: string, name: MansaIconName = "services") {
    return (
      <View style={styles.empty}>
        {icon(name)}
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.body}>{detail}</Text>
      </View>
    );
  }
  function directory(
    items: readonly ClientServiceDefinition[],
    emptyText = "Aucun organisme publié pour ce périmètre.",
  ) {
    if (demo) return empty("Aperçu de démonstration", "Le catalogue réel est masqué dans ce mode.");
    if (loading)
      return <View accessibilityLabel="Chargement du catalogue" style={styles.skeleton} />;
    if (!items.length) return empty("Rien à afficher", emptyText);
    return (
      <View style={styles.rows}>
        {items.map((item) =>
          row(
            item.name,
            `${item.organizationName} · ${availability[item.availability]}`,
            servicesDesign[item.category].icon,
            () => {
              remember(query);
              go({ kind: "organization", serviceId: item.serviceId });
            },
          ),
        )}
      </View>
    );
  }
  function shortcutGrid(items: readonly (typeof serviceShortcuts)[number][]) {
    return (
      <View style={styles.grid}>
        {items.map(([label, category, name]) => (
          <MotionPressable
            key={label}
            accessibilityLabel={label}
            onPress={() => {
              if (label === "Documents") go({ kind: "documents" });
              else if (resolveDemoBill(label) || label === "Recharge mobile")
                go({ kind: "topic", category, title: label, icon: name });
              else go({ kind: "category", category });
            }}
            containerStyle={styles.third}
            style={styles.shortcut}
          >
            <View style={styles.iconBox}>{icon(name, palette.text)}</View>
            <Text style={styles.shortcutLabel}>{label}</Text>
          </MotionPressable>
        ))}
      </View>
    );
  }
  function field(label: string, value: string, onChange: (value: string) => void, numeric = false) {
    return (
      <View style={styles.field}>
        {icon(numeric ? "sim" : "search", palette.muted, 18)}
        <TextInput
          value={value}
          onChangeText={onChange}
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={palette.muted}
          returnKeyType="search"
          keyboardType={numeric ? "phone-pad" : "default"}
          maxLength={70}
          onSubmitEditing={() => {
            if (route.kind === "search") remember(value);
          }}
          style={styles.input}
        />
        {value ? (
          <MotionPressable
            accessibilityLabel="Effacer"
            onPress={() => {
              onChange("");
            }}
            style={styles.iconButton}
          >
            {icon("close", palette.muted, 17)}
          </MotionPressable>
        ) : null}
      </View>
    );
  }
  function topic(category: ServiceCategory, label: string, name: MansaIconName) {
    if (label === "Échéances") go({ kind: "calendar" });
    else go({ kind: "topic", category, title: label, icon: name });
  }

  let content: ReactNode;
  switch (route.kind) {
    case "home":
      content = (
        <>
          <View style={styles.searchControls}>
            <Text accessibilityRole="header" style={[styles.pageTitle, styles.copy]}>
              Services
            </Text>
            <GlassActionButton
              accessibilityLabel="Scanner"
              accentColor={palette.accent}
              onPress={() => {
                go({ kind: "scan" });
              }}
            >
              {icon("qr")}
            </GlassActionButton>
            <GlassActionButton
              accessibilityLabel="Notifications Services"
              accentColor={palette.accent}
              onPress={() => {
                go({ kind: "notifications" });
              }}
            >
              {icon("message")}
            </GlassActionButton>
          </View>
          {hero(
            "Votre quotidien, simplifié.",
            "Vos paiements, démarches et services au même endroit.",
            "ticket",
            "MANSA SERVICES",
          )}
          <MotionPressable
            accessibilityLabel="Explorer le catalogue Services"
            onPress={() => {
              go({ kind: "search" });
            }}
            style={styles.catalogueEntry}
          >
            <View style={styles.iconBox}>{icon("services", palette.accent, 19)}</View>
            <View style={styles.copy}>
              <Text style={styles.label}>Explorer le catalogue</Text>
              <Text style={styles.muted}>Démarches, fournisseurs et organismes</Text>
            </View>
            {icon("chevronRight", palette.accent, 17)}
          </MotionPressable>
          <View style={styles.grid}>
            {(
              [
                [
                  "Mes services",
                  "services",
                  () => {
                    go({ kind: "my" });
                  },
                ],
                [
                  "Dépôt / retrait",
                  "transfer",
                  () => {
                    if (!demo) onNavigate("CASH_NETWORK");
                  },
                ],
                [
                  "Assistance",
                  "message",
                  () => {
                    if (!demo) onNavigate("SUPPORT");
                  },
                ],
                [
                  "Activité",
                  "activity",
                  () => {
                    if (!demo) onNavigate("ACTIVITY");
                  },
                ],
              ] as const
            ).map(([label, name, open], i) => (
              <MotionPressable
                key={label}
                disabled={demo && i > 0}
                onPress={open}
                containerStyle={styles.quarter}
                style={styles.shortcut}
              >
                <View style={styles.round}>{icon(name, palette.text, 19)}</View>
                <Text style={styles.shortcutLabel}>{label}</Text>
              </MotionPressable>
            ))}
          </View>
          {favorites.length ? section("Mes favoris", shortcutGrid(orderedFavorites)) : null}
          {section(
            "Explorer",
            <View style={styles.grid}>
              {servicesUniverseOrder.map((category) => {
                const universe = servicesDesign[category];
                return tile(
                  universe.title,
                  universe.caption,
                  universe.icon,
                  () => {
                    go({ kind: "category", category });
                  },
                  serviceAmbience[category],
                );
              })}
            </View>,
          )}
          {section("Services du quotidien", shortcutGrid(serviceShortcuts.slice(0, 6)))}
          {section("Services publics", shortcutGrid(serviceShortcuts.slice(6)))}
          {section(
            "Votre espace",
            <View style={styles.rows}>
              {row("Mes documents", "Portefeuille documentaire", "cards", () => {
                go({ kind: "documents" });
              })}
              {row("Échéances", "Calendrier et dates à suivre", "calendar", () => {
                go({ kind: "calendar" });
              })}
              {row("Mes favoris", "Personnaliser les raccourcis", "heart", () => {
                go({ kind: "favorites" });
              })}
              {row("Autorisations", "Confidentialité et données", "shield", () => {
                go({ kind: "privacy" });
              })}
            </View>,
          )}
          {message && !demo ? empty("Catalogue Services", message) : null}
          {retry && !demo ? action("Réessayer", retry) : null}
          {!demo ? action("Explorer en démonstration", toggleDemo) : null}
          {action(
            followSystem ? "Revenir à l’apparence Mansa" : "Suivre l’apparence du téléphone",
            () => {
              setFollowSystem((value) => !value);
            },
          )}
        </>
      );
      break;
    case "search":
      content = (
        <>
          {field("Rechercher un service…", query, setQuery)}
          {!searchTerm && recents.length
            ? section(
                "Recherches récentes",
                <View style={styles.rows}>
                  {recents.map((term) =>
                    row(term, "", "activity", () => {
                      setQuery(term);
                    }),
                  )}
                </View>,
              )
            : null}
          {suggestions.length
            ? section(
                "Suggestions",
                <View style={styles.rows}>
                  {suggestions.map(([label, category, name]) =>
                    row(label, servicesDesign[category].title, name, () => {
                      remember(query || label);
                      if (label === "Documents") go({ kind: "documents" });
                      else if (resolveDemoBill(label) || label === "Recharge mobile")
                        go({ kind: "topic", category, title: label, icon: name });
                      else go({ kind: "category", category });
                    }),
                  )}
                </View>,
              )
            : null}
          {!demo
            ? section(
                "Services et organismes",
                directory(matches, "Aucun résultat dans le catalogue publié."),
              )
            : null}
        </>
      );
      break;
    case "category": {
      const { category } = route;
      const universe = servicesDesign[category];
      content = (
        <>
          {category === "BILLS"
            ? action("Rechercher un fournisseur", () => {
                go({ kind: "search" });
              })
            : hero(
                universe.hero,
                universe.description,
                universe.icon,
                undefined,
                serviceAmbience[category],
              )}
          {category === "BILLS"
            ? section(
                "Paiement rapide",
                <View style={styles.grid}>
                  {tile("Scanner une facture", "", "qr", () => {
                    go({ kind: "scan", purpose: "bill" });
                  })}
                  {tile("Saisir une référence", "", "ticket", () => {
                    go({ kind: "reference" });
                  })}
                </View>,
              )
            : null}
          {category === "VEHICLE"
            ? row("Documents du véhicule", "Immatriculation et pièces autorisées", "cards", () => {
                go({ kind: "document", title: "Carte grise" });
              })
            : null}
          {universe.topics.length
            ? section(
                category === "PUBLIC_SERVICES"
                  ? "Explorer les démarches"
                  : category === "VEHICLE"
                    ? "Services automobiles"
                    : category === "INSURANCE"
                      ? "Explorer les protections"
                      : "Catégories",
                <View style={universe.layout === "grid" ? styles.grid : styles.rows}>
                  {universe.topics.map(([label, detail, name]) =>
                    (universe.layout === "grid" ? tile : row)(label, detail, name, () => {
                      topic(category, label, name);
                    }),
                  )}
                </View>,
              )
            : null}
          {category === "TELECOM" ? (
            <>
              {section(
                "Bénéficiaires",
                demo ? (
                  <View style={styles.grid}>
                    {tile("Moi", "Exemple", "profile", () => {
                      setPhone("00000000");
                    })}
                    {tile("Proche", "Exemple", "profile", () => {
                      setPhone("11111111");
                    })}
                  </View>
                ) : (
                  empty(
                    "Aucun bénéficiaire chargé",
                    "Les bénéficiaires autorisés apparaîtront ici.",
                    "profile",
                  )
                ),
              )}
              {section(
                "Nouvelle recharge",
                demo ? (
                  <>
                    {field("Numéro de téléphone fictif", phone, setPhone, true)}
                    {action(
                      "Continuer en démo",
                      () => {
                        go({ kind: "confirmation", purchase: "topup" });
                      },
                      "primary",
                      phone.trim().length < 5,
                    )}
                  </>
                ) : (
                  empty(
                    "Recharge non engagée",
                    "Choisissez une offre publiée pour vérifier le parcours disponible.",
                    "sim",
                  )
                ),
              )}
            </>
          ) : null}
          {category === "BILLS"
            ? row("Vos références", "Consulter les références enregistrées", "cards", () => {
                go({ kind: "my" });
              })
            : null}
          {category === "MOBILITY"
            ? row("Mes billets", "Billets et réservations", "ticket", () => {
                go({ kind: "my" });
              })
            : null}
          {category === "INSURANCE"
            ? row("Mes contrats", "Documents et garanties", "shield", () => {
                go({ kind: "my" });
              })
            : null}
          {section(
            "Organismes disponibles",
            demo
              ? row(
                  servicesDemo[category].organization,
                  "Organisme fictif · aperçu",
                  universe.icon,
                  () => {
                    go({
                      kind: "demoOrganization",
                      category,
                      title: universe.title,
                      icon: universe.icon,
                    });
                  },
                )
              : directory(services.filter((item) => item.category === category)),
          )}
          {!demo
            ? row(
                "Voir un parcours en démonstration",
                "Exemples fictifs propres à cet univers",
                universe.icon,
                () => {
                  feedback();
                  setDemo(true);
                  setPath([{ kind: "home" }, { kind: "category", category }]);
                  scroll.current?.scrollTo({ y: 0, animated: false });
                },
              )
            : null}
        </>
      );
      break;
    }
    case "topic": {
      const term = normalizeServiceQuery(route.title);
      const items = services.filter(
        (item) =>
          item.category === route.category &&
          normalizeServiceQuery(`${item.name} ${item.description}`).includes(term),
      );
      content = (
        <>
          {hero(
            route.title,
            servicesDesign[route.category].topics.find(([label]) => label === route.title)?.[1] ??
              servicesDesign[route.category].title,
            route.icon,
            undefined,
            serviceAmbience[route.category],
          )}
          {demo
            ? row(
                servicesDemo[route.category].organization,
                "Organisme fictif · aperçu",
                route.icon,
                () => {
                  go({
                    kind: "demoOrganization",
                    category: route.category,
                    title: route.title,
                    icon: route.icon,
                  });
                },
              )
            : directory(items)}
        </>
      );
      break;
    }
    case "demoOrganization": {
      const sample = servicesDemo[route.category];
      const bill = route.category === "BILLS" ? resolveDemoBill(route.title) : null;
      content = demo ? (
        <>
          {hero(
            route.title,
            sample.summary,
            route.icon,
            sample.organization,
            serviceAmbience[route.category],
          )}
          {bill
            ? action(
                "Voir la facture de démonstration",
                () => {
                  go({ kind: "confirmation", purchase: bill });
                },
                "primary",
              )
            : null}
          {route.category === "TELECOM"
            ? action(
                "Voir le parcours de recharge",
                () => {
                  go({ kind: "category", category: "TELECOM" });
                },
                "primary",
              )
            : null}
          {route.category === "PUBLIC_SERVICES" && route.title === "Passeport"
            ? action("Aperçu du suivi de passeport", () => {
                go({ kind: "tracking" });
              })
            : null}
          {section(
            "Étapes du parcours",
            <View style={styles.rows}>
              {sample.stages.map((step, index) => (
                <View key={step} style={styles.row}>
                  <View style={styles.iconBox}>
                    {icon(
                      index === 0 ? route.icon : index === 1 ? "search" : "ticket",
                      serviceAmbience[route.category],
                      18,
                    )}
                  </View>
                  <Text style={[styles.label, styles.copy]}>{step}</Text>
                </View>
              ))}
            </View>,
          )}
          {route.category === "VEHICLE"
            ? row("Documents du véhicule", "Carte grise de démonstration", "vehicle", () => {
                go({ kind: "document", title: "Carte grise" });
              })
            : null}
          {route.category === "EDUCATION"
            ? row("Documents scolaires", "Pièces illustratives", "education", () => {
                go({ kind: "document", title: "Documents scolaires" });
              })
            : null}
          {route.category === "MOBILITY"
            ? empty("Aperçu du billet", `${route.title} · titre fictif non utilisable`, route.icon)
            : null}
          {route.category === "INSURANCE"
            ? row("Attestation de couverture", "Exemple non contractuel", "shield", () => {
                go({ kind: "document", title: "Attestation d’assurance" });
              })
            : null}
        </>
      ) : (
        empty("Aperçu indisponible", "Cette fiche est réservée à la démonstration.")
      );
      break;
    }
    case "organization":
      content =
        !demo && service ? (
          <>
            {hero(
              service.name,
              service.organizationName,
              servicesDesign[service.category].icon,
              availability[service.availability],
            )}
            <Text style={styles.body}>{service.description}</Text>
            {section(
              "Identification disponible",
              <View style={styles.rows}>
                {service.identificationMethods.map((method) => (
                  <Text style={styles.listLabel} key={method}>
                    {methods[method] ?? method}
                  </Text>
                ))}
              </View>,
            )}
            {section(
              "Services proposés",
              <View style={styles.rows}>
                {service.supportsSavedReferences ? (
                  <Text style={styles.listLabel}>Références enregistrées</Text>
                ) : null}
                {service.supportsDraftResume ? (
                  <Text style={styles.listLabel}>Brouillon et reprise</Text>
                ) : null}
                {service.supportsAppointments ? (
                  <Text style={styles.listLabel}>Rendez-vous</Text>
                ) : null}
                {service.supportsDocuments ? <Text style={styles.listLabel}>Documents</Text> : null}
                {service.supportsPayment ? <Text style={styles.listLabel}>Paiement</Text> : null}
                {row("Contacter l’assistance", "Aide sur ce service", "message", () => {
                  onNavigate("SUPPORT");
                })}
              </View>,
            )}
            {empty(
              "Démarche non engagée",
              "Le catalogue publie les capacités de cet organisme. Aucune demande officielle ni paiement ne sera envoyé depuis cette fiche.",
            )}
          </>
        ) : (
          empty("Fiche indisponible", "Cet organisme ne figure plus dans le catalogue courant.")
        );
      break;
    case "my":
      content = (
        <>
          <View style={styles.grid}>
            {tile("Dossiers en cours", demo ? "2 · exemples" : "Consulter le suivi", "bag", () => {
              go({ kind: "tracking" });
            })}
            {tile(
              "Échéances à venir",
              demo ? "1 · exemple" : "Voir le calendrier",
              "calendar",
              () => {
                go({ kind: "calendar" });
              },
            )}
          </View>
          {section(
            "Références enregistrées",
            demo ? (
              <View style={styles.rows}>
                {row("Électricité", "Compteur fictif · 4821", "fast", () => {
                  go({ kind: "reference", bill: "Électricité" });
                })}
                {row("Eau", "Contrat fictif · 9032", "activity", () => {
                  go({ kind: "reference", bill: "Eau" });
                })}
                {row("Mon véhicule", "Immatriculation fictive", "qr", () => {
                  go({ kind: "category", category: "VEHICLE" });
                })}
              </View>
            ) : (
              empty(
                "Aucune référence reçue",
                "Les références personnelles proviennent d’une source autoritative.",
              )
            ),
          )}
          {section(
            "Suivi et justificatifs",
            <View style={styles.rows}>
              {row(
                "Suivi des démarches",
                demo ? "Demande administrative · exemple" : "Statut de vos dossiers",
                "activity",
                () => {
                  go({ kind: "tracking" });
                },
              )}
              {row("Mes documents", "Documents et reçus", "cards", () => {
                go({ kind: "documents" });
              })}
              {row("Mes favoris", "Raccourcis personnalisés", "heart", () => {
                go({ kind: "favorites" });
              })}
            </View>,
          )}
        </>
      );
      break;
    case "documents":
      content = (
        <>
          {hero(
            "Vos documents, en sécurité.",
            "Retrouvez vos justificatifs et documents autorisés.",
            "shield",
            "COFFRE DOCUMENTAIRE",
          )}
          {section(
            "Identité et documents",
            <View style={styles.rows}>
              {docTypes.map(([label, name]) =>
                row(label, "", name, () => {
                  go({ kind: "document", title: label });
                }),
              )}
            </View>,
          )}
          {action("Scanner un document", () => {
            go({ kind: "scan" });
          })}
          {!demo
            ? action("Ouvrir mes justificatifs financiers", onOpenDocuments)
            : savedReceipt
              ? row(
                  "Exemple de reçu enregistré",
                  "Visible dans cette simulation uniquement",
                  "ticket",
                  () => {
                    go({ kind: "receipt" });
                  },
                )
              : null}
        </>
      );
      break;
    case "document":
      content = (
        <>
          {demo
            ? hero(
                route.title,
                "Document illustratif · aucune vérification officielle",
                "cards",
                "APERÇU DOCUMENTAIRE",
              )
            : empty(
                "Aucun document disponible",
                "Un document ajouté n’est pas automatiquement vérifié ou officiel. Tout partage requiert votre consentement.",
                "shield",
              )}
          {action("Voir le parcours de scan", () => {
            go({ kind: "scan" });
          })}
        </>
      );
      break;
    case "favorites":
      content = (
        <>
          <Text style={styles.body}>Vos raccourcis préférés, toujours à portée de main.</Text>
          {!demo && favoriteStorageError ? (
            <Text style={styles.body}>
              Le stockage des favoris est indisponible sur cet appareil.
            </Text>
          ) : null}
          {favorites.length ? (
            <>
              {shortcutGrid(orderedFavorites)}
              {favorites.length > 1 ? (
                <View style={styles.rows}>
                  {favorites.map((label, index) => (
                    <MotionPressable
                      key={label}
                      disabled={index === 0}
                      accessibilityLabel={`Remonter ${label}`}
                      style={styles.row}
                      onPress={() => {
                        if (index === 0) return;
                        const next = [...favorites];
                        const previous = favorites[index - 1];
                        if (previous === undefined) return;
                        next.splice(index - 1, 2, label, previous);
                        updateFavorites(next);
                      }}
                    >
                      <Text style={[styles.label, styles.copy]}>{label}</Text>
                      {index ? (
                        <View style={styles.up}>{icon("chevronDown", palette.accent, 17)}</View>
                      ) : null}
                    </MotionPressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            empty("Pas encore de favoris", "Choisissez les raccourcis à garder ici.", "heart")
          )}
          {section(
            "Personnaliser",
            <View style={styles.rows}>
              {serviceShortcuts.map(([label, , name]) => (
                <MotionPressable
                  key={label}
                  accessibilityLabel={label}
                  accessibilityState={{ selected: favorites.includes(label) }}
                  style={styles.row}
                  onPress={() => {
                    toggleFavorite(label);
                  }}
                >
                  <View style={styles.iconBox}>{icon(name, palette.text, 18)}</View>
                  <Text style={[styles.label, styles.copy]}>{label}</Text>
                  {icon(
                    favorites.includes(label) ? "heart" : "plus",
                    favorites.includes(label) ? palette.jade : palette.muted,
                    18,
                  )}
                </MotionPressable>
              ))}
            </View>,
          )}
        </>
      );
      break;
    case "notifications":
      content = demo ? (
        section(
          "Aujourd’hui",
          <View style={styles.rows}>
            {row("Dossier mis à jour", "Vos pièces ont été vérifiées · exemple", "ticket", () => {
              go({ kind: "tracking" });
            })}
            {row("Échéance prochaine", "Facture d’électricité · exemple", "calendar", () => {
              go({ kind: "calendar" });
            })}
            {row("Paiement confirmé", "Reçu de démonstration", "finance", () => {
              go({ kind: "receipt" });
            })}
          </View>,
        )
      ) : (
        <>
          {empty(
            "Notifications Services",
            "Consultez la boîte MANSA pour les notifications réellement reçues.",
            "message",
          )}
          {action("Ouvrir mes notifications MANSA", onOpenNotifications)}
        </>
      );
      break;
    case "privacy":
      content = (
        <>
          {hero(
            "Vos données vous appartiennent.",
            "Consultez les règles de partage avec les organismes.",
            "shield",
          )}
          <View style={styles.rows}>
            {privacyTypes.map(([label, detail, name]) =>
              row(label, detail, name, () => {
                go({ kind: "authorization", title: label });
              }),
            )}
          </View>
        </>
      );
      break;
    case "authorization":
      content = empty(
        "Aucun accès affiché",
        "Aucune permission n’est donnée ni révoquée depuis cet aperçu. Un organisme ne reçoit que les données autorisées pour la démarche concernée.",
        "shield",
      );
      break;
    case "reference":
      content =
        demo && route.bill === undefined ? (
          section(
            "Choisir un type de facture",
            <View style={styles.rows}>
              {Object.keys(demoBills).map((label) =>
                row(label, "Exemple", "receipt", () => {
                  const bill = resolveDemoBill(label);
                  if (bill) go({ kind: "reference", bill });
                }),
              )}
            </View>,
          )
        ) : demo && route.bill !== undefined ? (
          <>
            <Text style={styles.label}>{demoBills[route.bill].label}</Text>
            {field("Référence fictive", reference, setReference)}
            {action(
              "Consulter la facture fictive",
              () => {
                go({ kind: "confirmation", purchase: route.bill ?? "Électricité" });
              },
              "primary",
              !reference.trim(),
            )}
          </>
        ) : (
          empty(
            "Choisissez d’abord un organisme",
            "La saisie de référence doit être validée par l’organisme. Aucune référence n’est collectée ici.",
            "ticket",
          )
        );
      break;
    case "scan":
      content = demo ? (
        <>
          <View
            style={styles.scanFrame}
            accessibilityLabel={
              scanReady ? "Document fictif reconnu" : "Cadre de scan de démonstration"
            }
          >
            {icon(scanReady ? "ticket" : "qr", scanReady ? palette.jade : palette.accent, 45)}
            {!scanReady ? (
              <Animated.View
                style={[
                  styles.scanLine,
                  {
                    transform: [
                      {
                        translateY: pulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-58, 58],
                        }),
                      },
                    ],
                  },
                ]}
              />
            ) : null}
          </View>
          <Text style={styles.body}>
            {scanReady
              ? "Document fictif reconnu. Aucune caméra n’a été utilisée."
              : "Aperçu visuel du scan. Aucun document réel n’est collecté."}
          </Text>
          {action(
            scanReady
              ? route.purpose === "bill"
                ? "Voir la facture fictive"
                : "Voir le document fictif"
              : "Tester la reconnaissance",
            () => {
              if (scanReady) {
                if (route.purpose === "bill") go({ kind: "confirmation" });
                else go({ kind: "document", title: "Document de démonstration" });
              } else {
                setScanReady(true);
                feedback();
              }
            },
            "primary",
          )}
        </>
      ) : (
        empty(
          "Scan non activé",
          "Ouvrez un workflow publié qui autorise la lecture ou utilisez la démonstration.",
          "qr",
        )
      );
      break;
    case "confirmation":
      content = demo ? (
        <>
          <View style={styles.center}>
            {icon("fast", palette.accent, 36)}
            <Text style={styles.body}>{samplePurchase.label}</Text>
            <Text style={styles.amount}>{samplePurchase.amount}</Text>
            <Text style={styles.muted}>Référence exemple · 4821</Text>
          </View>
          <View style={styles.rows}>
            {[
              [
                purchase === "topup" ? "Montant de la recharge" : "Montant de la facture",
                samplePurchase.amount,
              ],
              ["Frais de paiement", samplePurchase.fee],
              ["Frais MANSA", "0 XOF"],
              ["Total à payer", samplePurchase.total],
            ].map(([label, amount]) => (
              <View key={label} style={styles.row}>
                <Text style={[styles.body, styles.copy]}>{label}</Text>
                <Text style={styles.label}>{amount}</Text>
              </View>
            ))}
          </View>
          {section(
            "Moyen de paiement",
            <View style={styles.rows}>
              {(["wallet", "card"] as const).map((method) => (
                <MotionPressable
                  key={method}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: paymentMethod === method }}
                  onPress={() => {
                    setPaymentMethod(method);
                    feedback();
                  }}
                  style={styles.row}
                >
                  {icon(method === "wallet" ? "finance" : "cards")}
                  <Text style={[styles.label, styles.copy]}>
                    {method === "wallet" ? "Solde MANSA fictif" : "Carte fictive"}
                  </Text>
                  {paymentMethod === method ? icon("target", palette.jade, 18) : null}
                </MotionPressable>
              ))}
            </View>,
          )}
          {action(
            "Confirmer la simulation",
            () => {
              setSavedReceipt(false);
              setSharePreview(false);
              go({ kind: "receipt", purchase });
              if (haptics)
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                  () => undefined,
                );
            },
            "primary",
          )}
        </>
      ) : (
        empty(
          "Aucun devis de paiement",
          "Il faut un montant autoritatif et une confirmation du moteur de paiement.",
          "shield",
        )
      );
      break;
    case "receipt":
      content = demo ? (
        <>
          <View style={styles.center}>
            <Animated.View
              style={[
                styles.success,
                {
                  opacity: pulse,
                  transform: [
                    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) },
                  ],
                },
              ]}
            >
              <Svg width={43} height={43} viewBox="0 0 24 24" accessible={false}>
                <Path
                  d="m5 12 4.5 4.5L19 7"
                  fill="none"
                  stroke={palette.jade}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Animated.View>
            <Text style={styles.sectionTitle}>Paiement simulé</Text>
            <Text style={styles.amount}>{samplePurchase.total}</Text>
            <Text style={styles.body}>Aucun débit ni reçu officiel</Text>
          </View>
          <View style={styles.rows}>
            <View style={styles.row}>
              <Text style={[styles.body, styles.copy]}>Statut financier</Text>
              <Text style={styles.label}>Démonstration</Text>
            </View>
            {row("Reçu de démonstration", "Non officiel · aperçu uniquement", "ticket", () => {
              setSharePreview((value) => !value);
            })}
          </View>
          <View style={styles.grid}>
            {tile("Partager", "Aperçu uniquement", "share", () => {
              setSharePreview((value) => !value);
            })}
            {tile(
              savedReceipt ? "Enregistré en démo" : "Enregistrer",
              "Session de démonstration",
              savedReceipt ? "target" : "cards",
              () => {
                setSavedReceipt(true);
                feedback();
              },
            )}
          </View>
          {sharePreview
            ? empty(
                "Aperçu du reçu",
                `Exemple MANSA-DEMO · montant simulé ${samplePurchase.total}. Aucun fichier officiel ni partage externe.`,
              )
            : null}
          {action(
            "Terminé",
            () => {
              setPath([{ kind: "home" }, { kind: "my" }]);
              scroll.current?.scrollTo({ y: 0, animated: false });
            },
            "primary",
          )}
        </>
      ) : (
        empty(
          "Aucun reçu sélectionné",
          "Les reçus réels restent accessibles dans l’activité et les justificatifs.",
          "ticket",
        )
      );
      break;
    case "tracking":
      content = demo ? (
        <>
          {hero(
            "Demande de passeport",
            "Dossier fictif · en cours de traitement",
            "cards",
            "DÉMARCHE ADMINISTRATIVE",
          )}
          {section(
            "Progression du dossier",
            <Animated.View style={[styles.rows, { opacity: pulse }]}>
              {progress.map((label, index) => (
                <View style={styles.row} key={label}>
                  {icon(
                    index < 3 ? "target" : "activity",
                    index < 3 ? palette.jade : index === 3 ? palette.accent : palette.muted,
                  )}
                  <View style={styles.copy}>
                    <Text style={styles.label}>{label}</Text>
                    <Text style={styles.muted}>
                      {index < 3
                        ? "Étape illustrée"
                        : index === 3
                          ? "Étape actuelle fictive"
                          : "En attente"}
                    </Text>
                  </View>
                </View>
              ))}
            </Animated.View>,
          )}
          {row("Suivre mon dossier", "Aperçu des notifications", "message", () => {
            go({ kind: "notifications" });
          })}
          <Text style={styles.body}>
            Le statut administratif reste distinct du statut financier.
          </Text>
        </>
      ) : (
        empty(
          "Aucun dossier reçu",
          "Le paiement et la démarche ont des statuts séparés. Le suivi s’affiche uniquement après réception d’un dossier autoritatif.",
          "activity",
        )
      );
      break;
    case "calendar":
      content = (
        <CalendarContents
          demo={demo}
          styles={styles}
          palette={palette}
          onOpen={() => {
            go({ kind: "reference" });
          }}
        />
      );
      break;
  }

  return (
    <View style={styles.screen}>
      {route.kind !== "home" ? (
        <View style={styles.top}>
          <GlassActionButton
            accessibilityLabel="Retour"
            onPress={back}
            accentColor={palette.accent}
          >
            {icon("chevronLeft", palette.text)}
          </GlassActionButton>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
      ) : null}
      {demo ? (
        <View style={styles.demoStrip}>
          <Text style={styles.kicker}>MODE DÉMONSTRATION</Text>
          <MotionPressable
            accessibilityLabel="Quitter le mode démonstration"
            onPress={toggleDemo}
            style={styles.iconButton}
          >
            {icon("close", palette.accent, 18)}
          </MotionPressable>
        </View>
      ) : null}
      <ClientMotionFrame kind="detail" route={`${route.kind}:${title}`}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {content}
        </ScrollView>
      </ClientMotionFrame>
    </View>
  );
}

function CalendarContents({
  demo,
  styles,
  palette,
  onOpen,
}: {
  demo: boolean;
  styles: ReturnType<typeof makeStyles>;
  palette: Palette;
  onOpen: () => void;
}) {
  const [month, setMonth] = useState(() => {
    const date = demo ? new Date(2026, 11, 1) : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const [day, setDay] = useState(demo ? 18 : new Date().getDate());
  const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(
    month,
  );
  const example = demo && month.getFullYear() === 2026 && month.getMonth() === 11 && day === 18;
  const exampleMonth = demo && month.getFullYear() === 2026 && month.getMonth() === 11;
  const leading = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const change = (delta: number) => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
    setDay(1);
  };
  return (
    <>
      <View style={styles.calendarHeader}>
        <MotionPressable
          accessibilityLabel="Mois précédent"
          onPress={() => {
            change(-1);
          }}
          style={styles.iconButton}
        >
          <MansaIcon name="chevronLeft" color={palette.text} />
        </MotionPressable>
        <Text accessibilityRole="header" style={styles.calendarMonth}>
          {monthLabel}
        </Text>
        <MotionPressable
          accessibilityLabel="Mois suivant"
          onPress={() => {
            change(1);
          }}
          style={styles.iconButton}
        >
          <MansaIcon name="chevronRight" color={palette.text} />
        </MotionPressable>
      </View>
      <View style={styles.gridCalendar}>
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((label) => (
          <View key={label} style={styles.dayCell}>
            <Text style={styles.muted}>{label}</Text>
          </View>
        ))}
        {Array.from({ length: leading }, (_, index) => (
          <View key={`blank-${String(index)}`} style={styles.dayCell} />
        ))}
        {Array.from({ length: count }, (_, index) => index + 1).map((value) => (
          <MotionPressable
            key={value}
            accessibilityLabel={`${String(value)} ${monthLabel}${exampleMonth && value === 18 ? ", échéance fictive" : ""}`}
            accessibilityState={{ selected: day === value }}
            onPress={() => {
              setDay(value);
            }}
            containerStyle={styles.dayCell}
            style={[styles.dayButton, day === value && styles.daySelected]}
          >
            <Text style={[styles.label, day === value && styles.primaryLabel]}>{value}</Text>
            {exampleMonth && value === 18 ? (
              <View
                style={[styles.calendarDot, day === value ? styles.calendarDotSelected : null]}
              />
            ) : null}
          </MotionPressable>
        ))}
      </View>
      <Text style={styles.sectionTitle}>
        {day} {monthLabel}
      </Text>
      {example ? (
        <MotionPressable onPress={onOpen} style={styles.row}>
          <MansaIcon name="fast" color={palette.accent} />
          <Text style={styles.label}>Facture d’électricité · exemple</Text>
        </MotionPressable>
      ) : (
        <Text style={styles.body}>Aucune échéance disponible pour cette date.</Text>
      )}
    </>
  );
}

interface Palette {
  background: string;
  surface: string;
  raised: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  jade: string;
  cta: string;
  ctaText: string;
  selected: string;
}
const darkPalette: Palette = {
  background: colors.background,
  surface: colors.surface,
  raised: colors.surfaceRaised,
  border: colors.border,
  text: colors.text,
  muted: colors.textMuted,
  accent: clientSpaceThemes.services.accent,
  jade: colors.success,
  cta: colors.primary,
  ctaText: colors.primaryText,
  selected: "#D5BE91",
};
const lightPalette: Palette = {
  background: "#F5F5F6",
  surface: "#FFFFFF",
  raised: "#EDEDF0",
  border: "#DCDCE0",
  text: "#18191D",
  muted: "#565862",
  accent: "#755629",
  jade: "#20785F",
  cta: "#202126",
  ctaText: "#FFFFFF",
  selected: "#202126",
};
function makeStyles(p: Palette) {
  return StyleSheet.create({
    pageTitle: { color: p.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.65 },
    searchControls: { flexDirection: "row", alignItems: "center", gap: 7 },
    catalogueEntry: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 10,
      minHeight: 55,
      borderRadius: 16,
      backgroundColor: p.surface,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
    },
    screen: { flex: 1, backgroundColor: p.background },
    top: {
      minHeight: 54,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
    },
    title: { flex: 1, color: p.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.65 },
    iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    up: { transform: [{ rotate: "180deg" }] },
    content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24, gap: 12 },
    copy: { flex: 1, gap: 3 },
    section: { gap: 8 },
    sectionTitle: { color: p.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
    hero: {
      overflow: "hidden",
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 12,
      backgroundColor: p.surface,
      borderRadius: 19,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
    },
    heroArt: {
      backgroundColor: p.raised,
      borderWidth: 1,
      borderColor: p.accent,
      borderRadius: 13,
      transform: [{ rotate: "12deg" }],
      width: 48,
      height: 60,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 6,
    },
    heroTitle: {
      color: p.text,
      fontSize: 21,
      lineHeight: 25,
      letterSpacing: -0.5,
      fontWeight: "800",
      marginVertical: 3,
    },
    kicker: { color: p.accent, fontSize: 10, letterSpacing: 0.9, fontWeight: "800" },
    body: { color: p.muted, fontSize: 13, lineHeight: 18 },
    muted: { color: p.muted, fontSize: 12, lineHeight: 16 },
    label: { color: p.text, fontSize: 14, fontWeight: "700" },
    listLabel: { color: p.text, fontSize: 14, padding: 13 },
    field: {
      minHeight: 48,
      borderRadius: 13,
      backgroundColor: p.raised,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    input: { color: p.text, flex: 1, minHeight: 46, fontSize: 15 },
    grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
    half: { width: "49%" },
    third: { width: "32%" },
    quarter: { width: "24%" },
    tile: {
      minHeight: 80,
      flex: 1,
      borderRadius: 14,
      backgroundColor: p.surface,
      gap: 5,
      padding: 11,
    },
    shortcut: { alignItems: "center", gap: 5, minHeight: 62, paddingHorizontal: 2 },
    shortcutLabel: { color: p.text, fontSize: 11, lineHeight: 14, textAlign: "center" },
    iconBox: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: p.raised,
      alignItems: "center",
      justifyContent: "center",
    },
    round: {
      width: 38,
      height: 38,
      borderRadius: 21,
      backgroundColor: p.raised,
      alignItems: "center",
      justifyContent: "center",
    },
    rows: { borderRadius: 14, backgroundColor: p.surface, overflow: "hidden" },
    row: {
      minHeight: 53,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 11,
      paddingVertical: 7,
      gap: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
    empty: { gap: 5, padding: 13, borderRadius: 13, backgroundColor: p.surface },
    skeleton: { height: 75, backgroundColor: p.raised, borderRadius: 15 },
    action: {
      minHeight: 45,
      borderRadius: 28,
      paddingHorizontal: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: p.raised,
    },
    primary: { backgroundColor: p.cta },
    primaryLabel: { color: p.ctaText },
    dim: { opacity: 0.5 },
    demoStrip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingLeft: 16,
      backgroundColor: p.surface,
    },
    center: { alignItems: "center", gap: 8, paddingVertical: 12 },
    amount: { color: p.text, fontSize: 31, fontWeight: "800" },
    success: {
      width: 72,
      height: 72,
      borderRadius: 36,
      borderColor: p.jade,
      borderWidth: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    scanFrame: {
      minHeight: 185,
      borderRadius: 16,
      borderColor: p.accent,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: p.surface,
    },
    scanLine: {
      position: "absolute",
      top: "50%",
      left: 18,
      right: 18,
      height: 1,
      backgroundColor: p.accent,
    },
    gridCalendar: {
      flexDirection: "row",
      flexWrap: "wrap",
      backgroundColor: p.surface,
      borderRadius: 22,
      borderColor: p.border,
      borderWidth: 1,
      paddingVertical: 8,
    },
    calendarHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      padding: 8,
      borderRadius: 20,
      backgroundColor: p.raised,
      borderColor: p.border,
      borderWidth: 1,
    },
    calendarMonth: {
      flex: 1,
      textAlign: "center",
      color: p.text,
      fontSize: 17,
      fontWeight: "800",
      textTransform: "capitalize",
    },
    dayCell: { width: "14.2857%", minHeight: 44, alignItems: "center", justifyContent: "center" },
    dayButton: {
      width: "100%",
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 22,
    },
    daySelected: { backgroundColor: p.cta },
    calendarDot: {
      position: "absolute",
      bottom: 4,
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: p.accent,
    },
    calendarDotSelected: { backgroundColor: p.ctaText },
  });
}
const darkStyles = makeStyles(darkPalette);
const lightStyles = makeStyles(lightPalette);
