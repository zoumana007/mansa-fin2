/**
 * Compare database targets, never credentials. This is a local safety check,
 * not proof that different DNS names or proxies reach different databases.
 * @param {string} value
 */
function databaseTarget(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid PostgreSQL database URL; migration replay was not started.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || url.hash)
    throw new Error("Unsupported PostgreSQL database URL; migration replay was not started.");
  // Socket/connection overrides cannot be safely compared with the authority.
  for (const key of url.searchParams.keys()) {
    if (
      ["host", "hostaddr", "port", "dbname", "database", "service", "options"].includes(
        key.toLowerCase(),
      )
    )
      throw new Error("Ambiguous database connection override; migration replay was not started.");
  }
  let database;
  try {
    database = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error("Invalid PostgreSQL database name; migration replay was not started.");
  }
  if (!database || database.includes("/") || database.includes("\0"))
    throw new Error(
      "Explicit PostgreSQL database name required; migration replay was not started.",
    );
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const host = ["localhost", "127.0.0.1", "[::1]"].includes(hostname) ? "loopback" : hostname;
  return { host, port: url.port || "5432", database };
}

/**
 * @param {string | undefined} applicationUrl
 * @param {string} shadowUrl
 */
export function assertIsolatedShadowDatabase(applicationUrl, shadowUrl) {
  const shadow = databaseTarget(shadowUrl);
  if (!applicationUrl) return;
  const application = databaseTarget(applicationUrl);
  if (
    application.host === shadow.host &&
    application.port === shadow.port &&
    application.database === shadow.database
  )
    throw new Error(
      "Application and shadow URLs target the same PostgreSQL database; migration replay was not started.",
    );
}
