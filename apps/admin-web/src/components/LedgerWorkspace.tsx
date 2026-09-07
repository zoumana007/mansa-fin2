import { useEffect, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  getLedgerBalance,
  listLedgerAccounts,
  listLedgerEntries,
  type ControlLedgerAccount,
  type ControlLedgerBalance,
  type ControlLedgerEntry,
} from "../ledger/ledger-client";

export function LedgerWorkspace({ session }: { session: ControlSession }) {
  const [accounts, setAccounts] = useState<ControlLedgerAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [balance, setBalance] = useState<ControlLedgerBalance | null>(null);
  const [entries, setEntries] = useState<ControlLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selected = accounts.find((account) => account.id === selectedId) ?? null;
  useEffect(() => {
    let active = true;
    void listLedgerAccounts(session)
      .then((next) => {
        if (active) setAccounts(next);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Ledger indisponible.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);
  useEffect(() => {
    if (!selectedId) {
      setBalance(null);
      setEntries([]);
      return;
    }
    let active = true;
    setError(null);
    void Promise.all([
      getLedgerBalance(session, selectedId),
      listLedgerEntries(session, selectedId),
    ])
      .then(([nextBalance, nextEntries]) => {
        if (active) {
          setBalance(nextBalance);
          setEntries(nextEntries);
        }
      })
      .catch((caught: unknown) => {
        if (active)
          setError(caught instanceof Error ? caught.message : "Le compte Ledger est indisponible.");
      });
    return () => {
      active = false;
    };
  }, [selectedId, session]);
  return (
    <section className="workspace" aria-labelledby="ledger-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2 id="ledger-title">Ledger et soldes</h2>
        </div>
        <span className="count">{accounts.length} compte(s)</span>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="ledger-layout">
        <div className="profile-list" aria-label="Comptes Ledger">
          {loading ? <p className="empty">Chargement…</p> : null}
          {!loading && accounts.length === 0 ? <p className="empty">Aucun compte.</p> : null}
          {accounts.map((account) => (
            <button
              className={selectedId === account.id ? "profile active" : "profile"}
              type="button"
              key={account.id}
              aria-pressed={selectedId === account.id}
              onClick={() => {
                setSelectedId(account.id);
              }}
            >
              <strong>{account.publicReference}</strong>
              <span>
                {account.type} · {account.currencyCode}
              </span>
              <span>
                {account.countryCode} · {account.environment} · {account.status}
              </span>
            </button>
          ))}
        </div>
        <article className="conversation" aria-live="polite">
          {selected ? (
            <>
              <header>
                <div>
                  <p className="eyebrow">{selected.ownerType}</p>
                  <h3>{selected.publicReference}</h3>
                </div>
                <span className="status-chip">{selected.normalBalance}</span>
              </header>
              {balance ? (
                <div className="ledger-balance">
                  <strong>
                    {balance.balance} {balance.currencyCode}
                  </strong>
                  <span>
                    Débits {balance.debits} · Crédits {balance.credits}
                  </span>
                </div>
              ) : (
                <p className="empty">Chargement du solde…</p>
              )}
              <h4>Dernières écritures</h4>
              <ol className="message-list">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <p>
                      {entry.direction} · {entry.amount} {entry.currencyCode}
                    </p>
                    <small>
                      {entry.label} · {new Date(entry.createdAt).toLocaleString("fr-FR")}
                    </small>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="empty">Sélectionnez un compte pour consulter son solde.</p>
          )}
        </article>
      </div>
    </section>
  );
}
