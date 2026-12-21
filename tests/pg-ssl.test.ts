import { describe, expect, it } from "vitest";
import { describeSsl, resolveSsl } from "@/lib/db/ssl";

const POOLER =
  "postgresql://postgres.abcdefghijklmnop:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require";

describe("postgres TLS resolution", () => {
  it("treats sslmode=require as libpq does: encrypted, chain not verified", () => {
    // pg-connection-string maps `require` onto `verify-full`, which fails against
    // the Supabase pooler with SELF_SIGNED_CERT_IN_CHAIN.
    const { connectionString, ssl } = resolveSsl(POOLER);
    expect(ssl).toEqual({ rejectUnauthorized: false });
    expect(connectionString).not.toContain("sslmode");
    expect(connectionString).toContain("postgres.abcdefghijklmnop");
    expect(describeSsl(ssl)).toBe("encrypt-only");
  });

  it("keeps verification when the URL explicitly asks for it", () => {
    const { ssl } = resolveSsl(POOLER.replace("sslmode=require", "sslmode=verify-full"));
    expect(ssl).toEqual({ rejectUnauthorized: true });
    expect(describeSsl(ssl)).toBe("verify-full");
  });

  it("honours sslmode=disable", () => {
    const { connectionString, ssl } = resolveSsl(POOLER.replace("sslmode=require", "sslmode=disable"));
    expect(ssl).toBe(false);
    expect(connectionString).not.toContain("sslmode");
  });

  it("encrypts remote hosts even without an explicit sslmode", () => {
    const { ssl } = resolveSsl("postgresql://u:p@db.example.com:5432/postgres");
    expect(ssl).toEqual({ rejectUnauthorized: false });
  });

  it("skips TLS for local development", () => {
    expect(resolveSsl("postgresql://u:p@localhost:5432/postgres").ssl).toBe(false);
    expect(resolveSsl("postgresql://u:p@127.0.0.1:5432/postgres").ssl).toBe(false);
  });

  it("never throws on an unparseable URL", () => {
    const { connectionString, ssl } = resolveSsl("not a url");
    expect(connectionString).toBe("not a url");
    expect(ssl).toEqual({ rejectUnauthorized: false });
  });

  it("strips uselibpqcompat so the mode cannot be reinterpreted", () => {
    const { connectionString } = resolveSsl(`${POOLER}&uselibpqcompat=true`);
    expect(connectionString).not.toContain("uselibpqcompat");
  });
});
