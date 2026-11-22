import type { ClientSubscription } from "../api/client-subscriptions";

function textCell(value: string) {
  const safe =
    /^\s*[=+\-@＝＋－＠]/u.test(value) ||
    Array.from(value).some((character) => character.charCodeAt(0) < 32)
      ? `'${value}`
      : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function renderSubscriptionCsv(items: readonly ClientSubscription[]) {
  const header =
    "Nom,Catégorie,Devise,Montant en unités mineures,Fréquence,Cadence en jours,Prochaine échéance,Fin d’essai,Statut du suivi,Essentiel";
  const rows = items.map((item) =>
    [
      textCell(item.displayName),
      textCell(item.category ?? ""),
      textCell(item.currencyCode),
      textCell(item.amount),
      textCell(item.frequency),
      item.customFrequencyDays?.toString() ?? "",
      textCell(item.nextBillingAt?.slice(0, 10) ?? ""),
      textCell(item.trialEndsAt?.slice(0, 10) ?? ""),
      textCell(item.status),
      item.isEssential ? "Oui" : "Non",
    ].join(","),
  );
  return `\uFEFF${[header, ...rows].join("\r\n")}\r\n`;
}

interface SubscriptionExportDevice {
  available(): Promise<boolean>;
  create(contents: string, fileName: string): Promise<{ uri: string; dispose(): Promise<void> }>;
  share(uri: string): Promise<void>;
}

export async function shareSubscriptionCsvWithDevice(
  items: readonly ClientSubscription[],
  isCurrent: () => boolean,
  device: SubscriptionExportDevice,
) {
  const fileName = "mansa-abonnements.csv";
  if (!isCurrent()) return;
  if (!(await device.available())) throw new Error("Le partage de fichiers n’est pas disponible.");
  if (!isCurrent()) return;
  const file = await device.create(renderSubscriptionCsv(items), fileName);
  try {
    if (isCurrent()) await device.share(file.uri);
  } finally {
    await file.dispose();
  }
}

export async function shareSubscriptionCsv(
  items: readonly ClientSubscription[],
  isCurrent: () => boolean,
) {
  const { createPrivateExportDevice } = await import("./budget-export-device");
  return shareSubscriptionCsvWithDevice(
    items,
    isCurrent,
    createPrivateExportDevice({
      fileNamePattern: /^mansa-abonnements\.csv$/,
      directoryPrefix: "mansa-abonnements",
      dialogTitle: "Enregistrer ou partager vos abonnements",
    }),
  );
}
