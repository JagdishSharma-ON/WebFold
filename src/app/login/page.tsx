import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionProbe } from "@/components/auth/SessionProbe";
import { findSession, SESSION_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LogInPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await findSession(token);
  if (session) redirect("/app");

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Log in to WebFold"
      subtitle="Enter the username and PIN you chose when you created your account. Usernames are not case sensitive."
      footer={
        <p className="text-xs leading-relaxed text-white/45">
          Forgotten your PIN? Since WebFold never stores your email address a new PIN cannot be issued — you
          would need to create a new account.
        </p>
      }
    >
      <SessionProbe />
      <AuthForm mode="login" />
    </AuthShell>
  );
}
