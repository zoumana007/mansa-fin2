/** PrismaPg serializes DateTime parameters as UTC without an offset.
 * Enforce UTC per connection while retaining configured startup options.
 * Never changes the database/server timezone or logs a credential-bearing URL.
 */
export function withUtcPostgresSessionUrl(
  connectionString: string,
  environmentOptions = "",
): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("Invalid PostgreSQL connection configuration");
  }
  if (!["postgresql:", "postgres:"].includes(url.protocol))
    throw new Error("Invalid PostgreSQL connection configuration");
  const urlOptions = url.searchParams.getAll("options").at(-1) ?? "";
  const options = (urlOptions.length === 0 ? environmentOptions : urlOptions).trim();
  url.searchParams.set(
    "options",
    options.endsWith("-c timezone=UTC")
      ? options
      : `${options ? options + " " : ""}-c timezone=UTC`,
  );
  return url.toString();
}
