import { useEffect, useState } from "react";

import type { ControlSession } from "../auth/control-session";
import {
  canReadPermissions,
  listControlPermissions,
  listControlRoles,
  type ControlPermission,
  type ControlRole,
} from "../rbac/rbac-client";

export function RbacWorkspace({ session }: { session: ControlSession }) {
  const [roles, setRoles] = useState<ControlRole[]>([]);
  const [permissions, setPermissions] = useState<ControlPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mayReadPermissions = canReadPermissions(session.access);

  useEffect(() => {
    let active = true;
    const rolesRequest = listControlRoles(session);
    const permissionsRequest = mayReadPermissions
      ? listControlPermissions(session)
      : Promise.resolve([]);
    void Promise.all([rolesRequest, permissionsRequest])
      .then(([nextRoles, nextPermissions]) => {
        if (!active) return;
        setRoles(nextRoles);
        setPermissions(nextPermissions);
      })
      .catch((caught: unknown) => {
        if (active)
          setError(caught instanceof Error ? caught.message : "Le RBAC est indisponible.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mayReadPermissions, session]);

  return (
    <section className="workspace" aria-labelledby="rbac-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2 id="rbac-title">Rôles et permissions</h2>
        </div>
        <span className="count">{roles.length} rôle(s)</span>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p className="empty">Chargement…</p> : null}
      {!loading && roles.length === 0 ? <p className="empty">Aucun rôle actif.</p> : null}
      <div className="rbac-grid">
        {roles.map((role) => (
          <article className="rbac-card" key={role.id}>
            <header>
              <div>
                <p className="eyebrow">{role.code}</p>
                <h3>{role.name}</h3>
              </div>
              <span className="status-chip">{role.status}</span>
            </header>
            <p>{role.description ?? "Aucune description."}</p>
            <small>{role._count.assignments} affectation(s)</small>
            <ul>
              {role.permissions.map(({ permission }) => (
                <li key={permission.id}>{permission.code}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      {mayReadPermissions ? (
        <details className="permission-catalog">
          <summary>Catalogue des permissions ({permissions.length})</summary>
          <ul>
            {permissions.map((permission) => (
              <li key={permission.id}>
                <strong>{permission.code}</strong>
                {permission.description ? <span>{permission.description}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
