import { useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Linking, StyleSheet, Text, View } from "react-native";
import { ActionButton } from "./ActionButton";
import { ContentState } from "./ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function QrScanner({
  onCancel,
  onScanned,
  purpose = "merchant",
}: {
  onCancel: () => void;
  onScanned: (payload: string) => void;
  purpose?: "merchant" | "request";
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);

  if (permission === null)
    return <ContentState message="Vérification de l’accès à la caméra…" state="loading" />;

  if (!permission.granted)
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Scanner un QR
        </Text>
        <Text style={styles.body}>
          {purpose === "request"
            ? "La caméra lit le lien de la demande. Aucun paiement n’est lancé par le scan."
            : "La caméra sert uniquement à lire le QR présenté. La signature et l’expiration seront vérifiées par le serveur Mansa."}
        </Text>
        <ActionButton
          accessibilityHint="Demande l’autorisation d’utiliser la caméra"
          onPress={() => {
            if (permission.canAskAgain) void requestPermission();
            else void Linking.openSettings();
          }}
        >
          {permission.canAskAgain ? "Autoriser la caméra" : "Ouvrir les réglages"}
        </ActionButton>
        <ActionButton accessibilityHint="Ferme le scanner" onPress={onCancel} variant="secondary">
          Annuler
        </ActionButton>
      </View>
    );

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {purpose === "request" ? "Scanner le QR d’une demande" : "Scanner le QR commerçant"}
      </Text>
      <View style={styles.cameraFrame}>
        <CameraView
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          facing="back"
          onBarcodeScanned={
            locked
              ? undefined
              : ({ data }) => {
                  setLocked(true);
                  onScanned(data);
                }
          }
          style={styles.camera}
        />
        <View pointerEvents="none" style={styles.target} />
      </View>
      <Text style={styles.body}>Placez entièrement le QR dans le cadre.</Text>
      <ActionButton accessibilityHint="Ferme le scanner" onPress={onCancel} variant="secondary">
        Annuler
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  cameraFrame: {
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: "hidden",
    position: "relative",
  },
  camera: { flex: 1 },
  target: {
    borderColor: colors.primary,
    borderRadius: radius.md,
    borderWidth: 3,
    bottom: spacing.xl,
    left: spacing.xl,
    position: "absolute",
    right: spacing.xl,
    top: spacing.xl,
  },
});
