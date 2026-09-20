import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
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
import { MansaIcon } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const servicesTheme = clientSpaceThemes.services;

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
  ...runtime
}: ClientRuntime & { onNavigate: (destination: ServicesDestination) => void }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<ServicesRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | "ALL">("ALL");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);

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
      selectedCategory === "ALL"
        ? services
        : services.filter((service) => service.category === selectedCategory),
    [selectedCategory, services],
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
    return <ContentState message="Aucun catalogue Services n’est disponible." state="empty" />;
  if (data.state === "UNAVAILABLE") return <ContentState message={data.message} state="empty" />;

  if (data.state === "EMPTY" || data.snapshot === null) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <GlassPanel accentColor={servicesTheme.accent}>
          <Text accessibilityRole="header" style={styles.title}>
            Services
          </Text>
          <Text style={styles.body}>{data.message}</Text>
          <Text style={styles.caption}>
            Aucun organisme, tarif, échéance, dette, document officiel ou démarche n’est simulé. Ils
            apparaîtront uniquement après publication et activation par Mansa Control.
          </Text>
        </GlassPanel>
        <View style={styles.safeActions}>
          <ActionButton
            accessibilityHint="Ouvre votre activité"
            onPress={() => {
              onNavigate("ACTIVITY");
            }}
            variant="secondary"
          >
            Voir mon activité
          </ActionButton>
          <ActionButton
            accessibilityHint="Ouvre le réseau Cash"
            onPress={() => {
              onNavigate("CASH_NETWORK");
            }}
            variant="secondary"
          >
            Cash Network
          </ActionButton>
          <ActionButton
            accessibilityHint="Ouvre l’assistance"
            onPress={() => {
              onNavigate("SUPPORT");
            }}
            variant="secondary"
          >
            Aide Services
          </ActionButton>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerBlock}>
        <Text accessibilityRole="header" style={styles.title}>
          Services
        </Text>
        <Text style={styles.caption}>
          Catalogue v{data.snapshot.version} · {data.snapshot.countryCode}
        </Text>
      </View>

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

      <View style={styles.grid}>
        {filteredServices.map((service) => (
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

      {filteredServices.length === 0 ? (
        <ContentState message="Aucun service dans cette catégorie." state="empty" />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
    gap: spacing.sm,
    padding: spacing.lg,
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
