import { useEffect, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import { listControlPayments, type ControlPayment } from "../payment/payment-client";
export function PaymentWorkspace({ session }: { session: ControlSession }) {
  const [payments, setPayments] = useState<ControlPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void listControlPayments(session)
      .then((items) => {
        if (active) setPayments(items);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Paiements indisponibles.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);
  return (
    <section className="workspace" aria-labelledby="payments-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2 id="payments-title">Paiements</h2>
        </div>
        <span className="count">{payments.length} opération(s)</span>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p className="empty">Chargement…</p> : null}
      <div className="payment-list">
        {payments.map((payment) => (
          <article className="payment-row" key={payment.id}>
            <div>
              <strong>{payment.publicReference}</strong>
              <span>
                {payment.type} · {payment.status}
              </span>
            </div>
            <div>
              <strong>
                {payment.amount} {payment.currencyCode}
              </strong>
              <span>
                {payment.countryCode} · {new Date(payment.createdAt).toLocaleString("fr-FR")}
              </span>
            </div>
            <p>{payment.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
