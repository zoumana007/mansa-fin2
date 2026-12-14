import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getServicesRuntime,
  SERVICE_CATEGORIES,
  type ClientServiceDefinition,
  type ServiceCategory,
  type ServicesDestination,
  type ServicesRuntime,
} from "../api/services";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const servicesTheme = clientSpaceThemes.services;
const servicesPublicationRule = "publication et activation par Mansa Control";

const categoryLabels: Record<ServiceCategory, string> = {
  PUBLIC_SERVICES: "Public",
  BILLS: "Factures",
  EDUCATION: "Éducation",
  VEHICLE: "Véhicule",
  MOBILITY: "Mobilité",
  TELECOM: "Télécom",
  INSURANCE: "Assurance",
  OTHER: "Autres",
};
const categoryIcons: Record<ServiceCategory, MansaIconName> = {
  PUBLIC_SERVICES: "home",
  BILLS: "finance",
  EDUCATION: "ticket",
  VEHICLE: "qr",
  MOBILITY: "transfer",
  TELECOM: "sim",
  INSURANCE: "shield",
  OTHER: "services",
};

const serviceQuery = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

function ServicesSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.searchRow}>
      <MansaIcon name="search" color={servicesTheme.accent} size={19} />
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel="Rechercher un service"
        placeholder="Service, organisme, démarche…"
        placeholderTextColor={colors.textMuted}
        style={styles.searchInput}
        maxLength={80}
      />
      {value ? (
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          style={styles.searchClear}
          onPress={() => onChange("")}
        >
          <MansaIcon name="close" color={colors.textMuted} size={18} />
        </MotionPressable>
      ) : null}
    </View>
  );
}

const methodLabels: Record<string, string> = {
  SAVED_REFERENCE: "Référence enregistrée",
  SAVED_OBJECT: "Objet enregistré",
  MANUAL_REFERENCE: "Référence manuelle",
  CUSTOMER_NUMBER: "N° client",
  CONTRACT_NUMBER: "N° contrat",
  METER_NUMBER: "N° compteur",
  PHONE_NUMBER: "Téléphone",
  PLATE_NUMBER: "Plaque",
  VIN: "VIN",
  REGISTRATION_DOCUMENT_NUMBER: "Carte grise",
  STUDENT_ID: "Matricule étudiant",
  TAXPAYER_ID: "Identifiant contribuable",
  NOTICE_REFERENCE: "Référence avis",
  CASE_REFERENCE: "Référence dossier",
  QR_SCAN: "QR",
  BARCODE_SCAN: "Code-barres",
  NFC_READ: "NFC",
  RFID_READ: "RFID",
  DOCUMENT_SCAN: "Scan document",
  CAMERA_PLATE_SCAN: "Scan plaque",
  PROFILE_MANSA: "Profil Mansa",
  CONTACT_PICKER: "Contacts",
  PROVIDER_SEARCH: "Recherche organisme",
};

const plannedUniverses: readonly { category: ServiceCategory; description: string }[] = [
  {
    category: "PUBLIC_SERVICES",
    description: "Démarches, documents, taxes, rendez-vous et suivi de dossier.",
  },
  {
    category: "BILLS",
    description: "Factures, échéances, références enregistrées et reçus de paiement.",
  },
  { category: "EDUCATION", description: "Scolarité, frais, bourses et démarches autorisées." },
  { category: "VEHICLE", description: "Véhicule, amendes, vignettes, documents et échéances." },
  { category: "MOBILITY", description: "Transport et mobilité, selon les partenaires activés." },
  { category: "TELECOM", description: "Télécom, forfaits et références opérateur publiées." },
  { category: "INSURANCE", description: "Contrats, échéances, documents et assistance autorisés." },
];

function ServicesShortcuts({
  onNavigate,
  onOpenMyServices,
}: {
  onNavigate: (destination: ServicesDestination) => void;
  onOpenMyServices: () => void;
}) {
  const shortcuts = [
    { label: "Mes services", icon: "ticket", open: onOpenMyServices },
    { label: "Dépôts et retraits", icon: "finance", open: () => onNavigate("CASH_NETWORK") },
    { label: "Assistance", icon: "message", open: () => onNavigate("SUPPORT") },
    { label: "Activité", icon: "activity", open: () => onNavigate("ACTIVITY") },
  ] as const;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Accès rapides
      </Text>
      <View style={styles.shortcutRail}>
        {shortcuts.map(({ label, icon, open }) => (
          <MotionPressable
            key={label}
            accessibilityRole="button"
            onPress={open}
            containerStyle={styles.shortcutColumn}
            style={styles.shortcutCell}
          >
            <MansaIcon name={icon} color={servicesTheme.accent} size={23} />
            <Text style={styles.chipText}>{label}</Text>
          </MotionPressable>
        ))}
      </View>
    </View>
  );
}

function ServicesCataloguePreview({
  message,
  onNavigate,
  onOpenMyServices,
}: {
  message: string;
  onNavigate: (destination: ServicesDestination) => void;
  onOpenMyServices: () => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(null);
  const [query, setQuery] = useState("");
  const filteredUniverses = plannedUniverses.filter(({ category, description }) =>
    serviceQuery(`${categoryLabels[category]} ${description}`).includes(serviceQuery(query)),
  );
  const selected =
    plannedUniverses.find((universe) => universe.category === selectedCategory) ?? null;
  if (selected !== null) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <MotionPressable
          accessibilityLabel="Retour aux univers Services"
          onPress={() => {
            setSelectedCategory(null);
          }}
          style={styles.backButton}
        >
          <MansaIcon color={servicesTheme.accent} name="chevronLeft" size={19} />
          <Text style={styles.backText}>Services</Text>
        </MotionPressable>
        <GlassPanel accentColor={servicesTheme.accent} style={styles.previewHero}>
          <Text style={styles.previewEyebrow}>SERVICES</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {categoryLabels[selected.category]}
          </Text>
          <Text style={styles.body}>{selected.description}</Text>
        </GlassPanel>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Parcours quand le service est activé</Text>
          {[
            "Informations et conditions",
            "Identification et pièces autorisées",
            "Dossier, paiement et reçu distincts",
            "Suivi, notifications et assistance",
          ].map((stage, index) => (
            <View key={stage} style={styles.previewStage}>
              <Text style={styles.previewNumber}>{String(index + 1).padStart(2, "0")}</Text>
              <Text style={styles.previewStageText}>{stage}</Text>
            </View>
          ))}
        </View>
        <GlassPanel accentColor={servicesTheme.accent} style={styles.previewNotice}>
          <Text style={styles.sectionTitle}>Publication requise</Text>
          <Text style={styles.body}>
            Cet univers devient opérationnel uniquement après {servicesPublicationRule}, conformité
            et raccordement. Aucun formulaire, tarif, document ou organisme n’est simulé.
          </Text>
        </GlassPanel>
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <GlassPanel accentColor={servicesTheme.accent} style={styles.previewHero}>
        <Text style={styles.previewEyebrow}>SERVICES</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Vos services du quotidien.
        </Text>
        <Text style={styles.body}>
          Explorez les univers prévus. Les organismes et actions apparaîtront seulement lorsqu’ils
          seront réellement disponibles pour votre compte.
        </Text>
      </GlassPanel>
      <View style={styles.previewMessage}>
        <Text style={styles.caption}>{message}</Text>
      </View>
      <ServicesSearch value={query} onChange={setQuery} />
      <ServicesShortcuts onNavigate={onNavigate} onOpenMyServices={onOpenMyServices} />
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Univers Services</Text>
        <View style={styles.previewGrid}>
          {filteredUniverses.map((universe) => (
            <MotionPressable
              accessibilityLabel={`Découvrir ${categoryLabels[universe.category]}`}
              key={universe.category}
              containerStyle={styles.previewColumn}
              onPress={() => {
                setSelectedCategory(universe.category);
              }}
              style={styles.previewCard}
            >
              <MansaIcon
                name={categoryIcons[universe.category]}
                color={servicesTheme.accent}
                size={23}
              />
              <Text style={styles.itemTitle}>{categoryLabels[universe.category]}</Text>
              <Text numberOfLines={3} style={styles.caption}>
                {universe.description}
              </Text>
              <Text style={styles.previewLink}>Découvrir</Text>
            </MotionPressable>
          ))}
        </View>
        {filteredUniverses.length === 0 ? (
          <ContentState message="Aucun univers ne correspond à cette recherche." state="empty" />
        ) : null}
      </View>
      <Text style={styles.previewFooter}>
        Aucun organisme, tarif, échéance, dette, document officiel ou démarche n’est simulé.
      </Text>
    </ScrollView>
  );
}

function SkeletonBlock({ height = 104 }: { height?: number }) {
  return <View accessibilityLabel="Chargement" style={[styles.skeleton, { height }]} />;
}

function ServiceDetail({
  service,
  onBack,
}: {
  service: ClientServiceDefinition;
  onBack: () => void;
}) {
  const capabilities = [
    service.supportsSavedReferences ? "Références enregistrées" : null,
    service.supportsDraftResume ? "Brouillon / reprise" : null,
    service.supportsAppointments ? "Rendez-vous" : null,
    service.supportsDocuments ? "Documents" : null,
    service.supportsPayment ? "Paiement" : null,
  ].filter((value): value is string => value !== null);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <MotionPressable
        accessibilityHint="Revient au catalogue des services"
        accessibilityLabel="Retour aux services"
        onPress={onBack}
        style={styles.backButton}
      >
        <MansaIcon color={servicesTheme.accent} name="chevronLeft" size={19} />
        <Text style={styles.backText}>Services</Text>
      </MotionPressable>
      <GlassPanel accentColor={servicesTheme.accent}>
        <View style={styles.rowBetween}>
          <Text accessibilityRole="header" style={styles.title}>
            {service.name}
          </Text>
          <Text
            style={[styles.statusBadge, service.availability !== "ACTIVE" && styles.warningBadge]}
          >
            {service.availability}
          </Text>
        </View>
        <Text style={styles.organization}>{service.organizationName}</Text>
        <Text style={styles.body}>{service.description}</Text>
      </GlassPanel>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Identification disponible</Text>
        <View style={styles.wrap}>
          {service.identificationMethods.map((method) => (
            <View key={method} style={styles.chipStatic}>
              <Text style={styles.chipText}>{methodLabels[method] ?? method}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Parcours supporté</Text>
        {capabilities.length === 0 ? (
          <Text style={styles.body}>
            Aucune capacité opérationnelle n’est publiée pour ce service.
          </Text>
        ) : (
          <View style={styles.wrap}>
            {capabilities.map((label) => (
              <View key={label} style={styles.chipStatic}>
                <Text style={styles.chipText}>{label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <GlassPanel accentColor={servicesTheme.accent}>
        <Text style={styles.sectionTitle}>Statuts séparés</Text>
        <Text style={styles.body}>
          Le paiement et le dossier administratif restent deux états distincts. Un paiement réussi
          ne signifie jamais que la démarche est terminée.
        </Text>
      </GlassPanel>

      <ContentState
        message="Le workflow transactionnel de cette démarche n’est pas encore raccordé dans ce client. Aucune demande officielle ne sera envoyée depuis cet écran."
        state="empty"
      />
    </ScrollView>
  );
}

export function ServicesScreen({
  onNavigate,
  onOpenMyServices,
  ...runtime
}: ClientRuntime & {
  onNavigate: (destination: ServicesDestination) => void;
  onOpenMyServices: () => void;
}) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<ServicesRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | "ALL">("ALL");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (runtime.session === null) {
      setState("ready");
      setData(null);
      return;
    }
    if (runtime.connectionState !== "online") {
      setState("ready");
      return;
    }
    let active = true;
    setState("loading");
    setError(null);
    void getServicesRuntime(runtime.session)
      .then((value) => {
        if (!active) return;
        setData(value);
        setState("ready");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "Services est indisponible.");
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [refreshKey, runtime.connectionState, runtime.session]);

  const services = useMemo(() => data?.snapshot?.services ?? [], [data?.snapshot?.services]);
  const visibleCategories = useMemo(
    () =>
      SERVICE_CATEGORIES.filter((category) =>
        services.some((service) => service.category === category),
      ),
    [services],
  );
  const filteredServices = useMemo(
    () =>
      services.filter(
        (service) =>
          (selectedCategory === "ALL" || service.category === selectedCategory) &&
          serviceQuery(
            `${service.name} ${service.organizationName} ${service.description}`,
          ).includes(serviceQuery(query)),
      ),
    [query, selectedCategory, services],
  );
  const selectedService =
    selectedServiceId === null
      ? null
      : (services.find((service) => service.serviceId === selectedServiceId) ?? null);

  if (selectedService !== null)
    return (
      <ServiceDetail
        service={selectedService}
        onBack={() => {
          setSelectedServiceId(null);
        }}
      />
    );

  if (runtime.session === null)
    return <ContentState message="Connectez-vous pour accéder aux Services." state="empty" />;
  if (runtime.connectionState !== "online" && data === null) {
    return (
      <ContentState
        message="Services nécessite une première connexion pour charger un catalogue publié."
        state="empty"
      />
    );
  }

  if (state === "loading") {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <SkeletonBlock height={86} />
        <SkeletonBlock height={52} />
        <SkeletonBlock height={126} />
        <SkeletonBlock height={126} />
      </ScrollView>
    );
  }

  if (state === "error") {
    return (
      <View style={styles.centered}>
        <ContentState message={error ?? "Services est indisponible."} state="empty" />
        <ActionButton
          accessibilityHint="Recharge les services"
          onPress={() => {
            setRefreshKey((value) => value + 1);
          }}
        >
          Réessayer
        </ActionButton>
      </View>
    );
  }

  if (data === null)
    return (
      <ServicesCataloguePreview
        message="Le catalogue Services est en cours de préparation."
        onNavigate={onNavigate}
        onOpenMyServices={onOpenMyServices}
      />
    );
  if (data.state === "UNAVAILABLE")
    return (
      <ServicesCataloguePreview
        message={data.message}
        onNavigate={onNavigate}
        onOpenMyServices={onOpenMyServices}
      />
    );

  if (data.state === "EMPTY" || data.snapshot === null) {
    return (
      <ServicesCataloguePreview
        message={data.message}
        onNavigate={onNavigate}
        onOpenMyServices={onOpenMyServices}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerBlock}>
        <Text accessibilityRole="header" style={styles.title}>
          Services
        </Text>
        <Text style={styles.caption}>
          Vos démarches, factures et services disponibles dans votre pays.
        </Text>
      </View>
      <ServicesSearch value={query} onChange={setQuery} />
      <ServicesShortcuts onNavigate={onNavigate} onOpenMyServices={onOpenMyServices} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <MotionPressable
          accessibilityLabel="Tous les services"
          accessibilityState={{ selected: selectedCategory === "ALL" }}
          onPress={() => {
            setSelectedCategory("ALL");
          }}
          style={[styles.chip, selectedCategory === "ALL" && styles.chipSelected]}
        >
          <Text style={styles.chipText}>Tous</Text>
        </MotionPressable>
        {visibleCategories.map((category) => (
          <MotionPressable
            accessibilityLabel={`Services ${categoryLabels[category]}`}
            accessibilityState={{ selected: selectedCategory === category }}
            key={category}
            onPress={() => {
              setSelectedCategory(category);
            }}
            style={[styles.chip, selectedCategory === category && styles.chipSelected]}
          >
            <Text style={styles.chipText}>{categoryLabels[category]}</Text>
          </MotionPressable>
        ))}
      </ScrollView>

      {visibleCategories
        .filter((category) => filteredServices.some((service) => service.category === category))
        .map((category) => (
          <View key={category} style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {categoryLabels[category]}
            </Text>
            <View style={styles.grid}>
              {filteredServices
                .filter((service) => service.category === category)
                .map((service) => (
                  <MotionPressable
                    accessibilityHint="Ouvre les informations et capacités publiées de ce service"
                    accessibilityLabel={`${service.name}, ${service.organizationName}`}
                    key={service.serviceId}
                    onPress={() => {
                      setSelectedServiceId(service.serviceId);
                    }}
                    style={styles.serviceCard}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.itemTitle}>{service.name}</Text>
                      <Text
                        style={[
                          styles.statusBadge,
                          service.availability !== "ACTIVE" && styles.warningBadge,
                        ]}
                      >
                        {service.availability}
                      </Text>
                    </View>
                    <Text style={styles.organization}>{service.organizationName}</Text>
                    <Text numberOfLines={3} style={styles.body}>
                      {service.description}
                    </Text>
                    <Text style={styles.caption}>
                      {categoryLabels[service.category]} · {service.countryCode}
                    </Text>
                  </MotionPressable>
                ))}
            </View>
          </View>
        ))}

      {filteredServices.length === 0 ? (
        <ContentState
          message={
            query.trim()
              ? "Aucun service ne correspond à cette recherche."
              : "Aucun service dans cette catégorie."
          }
          state="empty"
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingLeft: 12,
    paddingRight: 4,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, color: colors.text, minHeight: 44, fontSize: 14 },
  searchClear: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  shortcutColumn: { flex: 1, minWidth: 0 },
  shortcutRail: { flexDirection: "row", gap: spacing.sm },
  shortcutCell: {
    flex: 1,
    minHeight: 66,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.xs,
    backgroundColor: colors.surfaceGlass,
    borderRadius: radius.md,
  },
  container: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  centered: { flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.lg },
  skeleton: {
    backgroundColor: servicesTheme.glow,
    borderColor: servicesTheme.accent,
    borderRadius: radius.lg,
    borderWidth: 1,
    opacity: 0.65,
  },
  headerBlock: { gap: spacing.xs },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "900", flex: 1 },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  organization: { color: servicesTheme.accent, fontSize: typography.caption, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipSelected: { backgroundColor: servicesTheme.glow, borderColor: servicesTheme.accent },
  chipStatic: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  chipText: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  grid: { gap: spacing.md },
  serviceCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  itemTitle: { color: colors.text, flex: 1, fontSize: typography.body, fontWeight: "800" },
  rowBetween: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  statusBadge: {
    backgroundColor: servicesTheme.glow,
    borderRadius: radius.pill,
    color: servicesTheme.accent,
    fontSize: typography.caption,
    overflow: "hidden",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  warningBadge: { color: colors.accent },
  safeActions: { gap: spacing.sm },
  previewHero: { gap: spacing.sm, padding: spacing.xl },
  previewEyebrow: {
    color: servicesTheme.accent,
    fontSize: typography.caption,
    fontWeight: "900",
    letterSpacing: 1,
  },
  previewMessage: {
    backgroundColor: servicesTheme.glow,
    borderColor: "rgba(171, 201, 139, 0.34)",
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  previewGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.sm,
  },
  previewColumn: { width: "48.5%" },
  previewCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexGrow: 1,
    gap: spacing.sm,
    minHeight: 140,
    padding: spacing.md,
  },
  previewLink: { color: servicesTheme.accent, fontSize: typography.caption, fontWeight: "900" },
  previewFooter: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 19,
    textAlign: "center",
  },
  previewStage: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.md,
  },
  previewNumber: {
    color: servicesTheme.accent,
    fontSize: typography.caption,
    fontWeight: "900",
    width: 24,
  },
  previewStageText: { color: colors.text, flex: 1, fontSize: typography.body, fontWeight: "700" },
  previewNotice: { gap: spacing.sm, padding: spacing.lg },
  section: { gap: spacing.sm },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  backButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  backText: { color: servicesTheme.accent, fontSize: typography.body, fontWeight: "800" },
});
