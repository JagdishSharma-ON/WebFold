/**
 * TLS decisions for the Postgres driver.
 *
 * `pg` merges the parsed connection string *over* the config object, so an
 * `sslmode` in the URL always wins over an explicit `ssl` option. Since
 * pg-connection-string treats `require` as an alias for `verify-full`, a
 * Supabase pooler URL (`?sslmode=require`) would demand a certificate chain
 * Node does not trust and fail with `SELF_SIGNED_CERT_IN_CHAIN`.
 *
 * We therefore parse the mode ourselves, remove it from the URL, and hand the
 * driver an explicit `ssl` value — libpq semantics, no surprises:
 *
 * | `sslmode`                        | Result                                   |
 * | -------------------------------- | ---------------------------------------- |
 * | `disable`                        | no TLS                                   |
 * | `verify-full`, `verify-ca`       | TLS, certificate chain verified          |
 * | `require`, `prefer`, `no-verify` | TLS, encrypted, chain not verified       |
 * | absent                           | TLS unless the host is local             |
 */
export type SslChoice = false | { rejectUnauthorized: boolean };

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/;

export function resolveSsl(connectionString: string): { connectionString: string; ssl: SslChoice } {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    // Not a URL we understand: leave it alone, but never let verification
    // failures masquerade as "database unreachable".
    return { connectionString, ssl: { rejectUnauthorized: false } };
  }

  const mode = (url.searchParams.get("sslmode") ?? "").toLowerCase();
  url.searchParams.delete("sslmode");
  url.searchParams.delete("uselibpqcompat");

  const local = LOCAL_HOST.test(url.hostname);

  let ssl: SslChoice;
  switch (mode) {
    case "disable":
      ssl = false;
      break;
    case "verify-full":
    case "verify-ca":
      ssl = { rejectUnauthorized: true };
      break;
    case "require":
    case "prefer":
    case "no-verify":
      ssl = { rejectUnauthorized: false };
      break;
    default:
      ssl = local ? false : { rejectUnauthorized: false };
  }

  return { connectionString: url.toString(), ssl };
}

/** Short, secret-free description for logs. */
export function describeSsl(ssl: SslChoice): string {
  if (ssl === false) return "off";
  return ssl.rejectUnauthorized ? "verify-full" : "encrypt-only";
}
