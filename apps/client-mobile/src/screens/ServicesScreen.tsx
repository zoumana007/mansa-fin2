import { useEffect, useState } from "react";
import type { ClientRuntime } from "../api/client-session";
import {
  getServicesRuntime,
  type ServicesDestination,
  type ServicesRuntime,
} from "../api/services";
import { ServicesWorkspace } from "./ServicesWorkspace";

const servicesPublicationRule = "publication et activation par Mansa Control";

type Props = ClientRuntime & {
  onNavigate: (destination: ServicesDestination) => void;
  onOpenDocuments: () => void;
  onOpenNotifications: () => void;
  initialPage?: "home" | "my";
};

export function ServicesScreen(props: Props) {
  const scope = JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId]);
  return <ServicesSession key={scope} {...props} />;
}

function ServicesSession({ session, connectionState, ...props }: Props) {
  const [data, setData] = useState<ServicesRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (session === null || connectionState !== "online") {
      setLoading(false);
      setData(null);
      setError(null);
      return;
    }
    let current = true;
    setLoading(true);
    setError(null);
    void getServicesRuntime(session).then(
      (result) => {
        if (!current) return;
        setData(result);
        setLoading(false);
      },
      () => {
        if (!current) return;
        setData(null);
        setError("Impossible de charger le catalogue Services.");
        setLoading(false);
      },
    );
    return () => {
      current = false;
    };
  }, [session, connectionState, revision]);

  const online = session !== null && connectionState === "online";
  const services =
    online && !error && !loading && data?.state === "READY" ? (data.snapshot?.services ?? []) : [];
  const message =
    session === null
      ? "Connectez-vous pour charger les organismes autorisés."
      : !online
        ? "Une connexion est nécessaire pour charger le catalogue publié."
        : (error ??
          (data?.state !== "READY" && !loading
            ? (data?.message ?? `Catalogue soumis à ${servicesPublicationRule}.`)
            : null));

  return (
    <ServicesWorkspace
      {...props}
      favoritesScope={session ? JSON.stringify([session.apiBaseUrl, session.payerWalletId]) : null}
      services={services}
      loading={loading}
      message={message}
      retry={
        online && error
          ? () => {
              setRevision((value) => value + 1);
            }
          : null
      }
    />
  );
}
