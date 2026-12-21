import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionProbe } from "@/components/auth/SessionProbe";
import { findSession, SESSION_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await findSession(token);
  if (session) redirect("/app");

  return (
    <AuthShell
      eyebrow="New here?"
      title="Create your WebFold"
      subtitle="Pick a username and a 5-character PIN. That is your whole account — no email, no password to forget."
      footer={
        <p className="text-xs leading-relaxed text-white/45">
          Your PIN is hashed with bcrypt before it is stored. We cannot read it, and we cannot recover it for
          you.
        </p>
      }
    >
      <SessionProbe />
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
