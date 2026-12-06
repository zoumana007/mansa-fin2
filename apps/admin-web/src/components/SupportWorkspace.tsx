import { useEffect, useState, type SyntheticEvent } from "react";

import type { ControlSession } from "../auth/control-session";
import {
  canReplySupport,
  getOperatorTicket,
  listOperatorTickets,
  replyOperatorTicket,
  type OperatorConversation,
  type OperatorTicket,
} from "../support/support-client";

interface SupportWorkspaceProps {
  session: ControlSession;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Le support ne peut pas être chargé.";
}
const occurrenceResults = {
  CONFIRMED: "Débit confirmé",
  FAILED: "Échec confirmé",
  REVERSED: "Virement extourné",
  UNKNOWN: "Résultat financier à vérifier",
} as const;

export function SupportWorkspace({ session }: SupportWorkspaceProps) {
  const [tickets, setTickets] = useState<OperatorTicket[]>([]);
  const [conversation, setConversation] = useState<OperatorConversation | null>(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [activeReference, setActiveReference] = useState<string | undefined>();
  const mayReply = canReplySupport(session.access);

  useEffect(() => {
    let active = true;
    void listOperatorTickets(session)
      .then((result) => {
        if (active) setTickets(result);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  async function selectTicket(ticket: OperatorTicket) {
    setLoading(true);
    setError(null);
    try {
      setConversation(await getOperatorTicket(session, ticket.id));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  async function search(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || sending) return;
    const query = reference.trim().toLowerCase() || undefined;
    setLoading(true);
    setError(null);
    try {
      setTickets(await listOperatorTickets(session, undefined, query));
      setActiveReference(query);
      setConversation(null);
      setReply("");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  async function submitReply(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!conversation || !mayReply) return;
    setSending(true);
    setError(null);
    try {
      await replyOperatorTicket(session, conversation.id, {
        body: reply,
        expectedVersion: conversation.version,
      });
      setReply("");
      const [updatedConversation, updatedTickets] = await Promise.all([
        getOperatorTicket(session, conversation.id),
        listOperatorTickets(session, undefined, activeReference),
      ]);
      setConversation(updatedConversation);
      setTickets(updatedTickets);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="support-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2 id="support-title">Support opérations</h2>
        </div>
        <span className="count">{tickets.length} ticket(s)</span>
      </div>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <form className="reply-form" onSubmit={(event) => void search(event)}>
        <label htmlFor="support-reference">Référence du dossier ou du virement planifié</label>
        <input
          id="support-reference"
          value={reference}
          maxLength={36}
          autoComplete="off"
          onChange={(event) => {
            setReference(event.target.value);
          }}
        />
        <button type="submit" disabled={loading || sending}>
          {reference.trim().length === 0
            ? "Afficher tous les dossiers récents"
            : "Rechercher le dossier"}
        </button>
      </form>

      <div className="support-layout">
        <div className="ticket-list" aria-label="Tickets de support">
          {loading && tickets.length === 0 ? <p className="empty">Chargement…</p> : null}
          {!loading && tickets.length === 0 ? <p className="empty">Aucun ticket ouvert.</p> : null}
          {tickets.map((ticket) => (
            <button
              className={conversation?.id === ticket.id ? "ticket active" : "ticket"}
              type="button"
              key={ticket.id}
              aria-pressed={conversation?.id === ticket.id}
              disabled={loading || sending}
              onClick={() => {
                void selectTicket(ticket);
              }}
            >
              <strong>{ticket.subject}</strong>
              <span>{ticket.publicReference}</span>
              <span>
                {ticket.priority} · {ticket.status}
              </span>
            </button>
          ))}
        </div>

        <article className="conversation" aria-live="polite">
          {conversation ? (
            <>
              <header>
                <div>
                  <p className="eyebrow">{conversation.publicReference}</p>
                  <h3>{conversation.subject}</h3>
                </div>
                <span>{conversation.productCode}</span>
              </header>
              {conversation.scheduledContext == null ? null : (
                <section aria-label="Échéance liée au dossier">
                  <p>
                    {conversation.scheduledContext.scheduleReference} ·{" "}
                    {new Date(conversation.scheduledContext.scheduledAt).toLocaleString("fr-FR", {
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </p>
                  <p>{occurrenceResults[conversation.scheduledContext.result]}</p>
                  {conversation.scheduledContext.paused ? <p>Programmation en pause.</p> : null}
                  {conversation.scheduledContext.transferReference === null ? null : (
                    <p>{conversation.scheduledContext.transferReference}</p>
                  )}
                </section>
              )}
              <ol className="message-list">
                {conversation.messages.map((message) => (
                  <li key={message.id}>
                    <p>{message.body}</p>
                    <small>{new Date(message.createdAt).toLocaleString("fr-FR")}</small>
                  </li>
                ))}
              </ol>
              {mayReply ? (
                <form
                  className="reply-form"
                  onSubmit={(event) => {
                    void submitReply(event);
                  }}
                >
                  <label htmlFor="support-reply">Réponse au demandeur</label>
                  <textarea
                    id="support-reply"
                    required
                    maxLength={2000}
                    value={reply}
                    onChange={(event) => {
                      setReply(event.target.value);
                    }}
                  />
                  <button type="submit" disabled={sending || reply.trim().length === 0}>
                    {sending ? "Envoi…" : "Envoyer la réponse"}
                  </button>
                </form>
              ) : (
                <p className="empty">Permission de réponse non accordée.</p>
              )}
            </>
          ) : (
            <p className="empty">Sélectionnez un ticket pour afficher la conversation.</p>
          )}
        </article>
      </div>
    </section>
  );
}
