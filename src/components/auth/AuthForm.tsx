"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { storeToken, workspaceUrlWithToken } from "@/lib/client-session";
import { logInSchema, signUpSchema } from "@/lib/validation";

type Mode = "signup" | "login";

export function AuthForm({ mode }: { mode: Mode }) {
  const usernameId = useId();
  const pinId = useId();
  const confirmId = useId();

  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isSignUp = mode === "signup";

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const candidate = isSignUp ? { username, pin, confirmPin } : { username, pin };
    const schema = isSignUp ? signUpSchema : logInSchema;
    const parsed = schema.safeParse(candidate);

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_");
        if (!next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }

    setPending(true);
    try {
      const result = await apiFetch<{ token?: string }>(isSignUp ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, pin }),
      });
      // Mirror the token: cookies are the primary credential, but an embedded
      // preview frame may not receive them at all.
      storeToken(result?.token);
      // A full document load guarantees the new cookie is sent with the next
      // request. The token also rides along in the fragment, because a
      // sandboxed frame can refuse cookies *and* storage entirely.
      window.location.replace(workspaceUrlWithToken(result?.token));
    } catch (error) {
      if (error instanceof ApiClientError) {
        setFieldErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="rounded-[8px] border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-[13px] leading-relaxed text-red-200"
        >
          {formError}
        </div>
      ) : null}

      <div>
        <label className="wf-label" htmlFor={usernameId}>
          Username
        </label>
        <input
          id={usernameId}
          name="username"
          className="wf-input"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="ana"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={24}
          aria-invalid={Boolean(fieldErrors.username)}
          aria-describedby={fieldErrors.username ? `${usernameId}-error` : undefined}
          required
        />
        {fieldErrors.username ? (
          <p id={`${usernameId}-error`} className="mt-1.5 text-[12px] text-red-300">
            {fieldErrors.username}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-white/30">Not case sensitive — “Ana” and “ana” are the same.</p>
        )}
      </div>

      <div>
        <label className="wf-label" htmlFor={pinId}>
          {isSignUp ? "Choose your 5-character PIN" : "5-character PIN"}
        </label>
        <div className="relative">
          <input
            id={pinId}
            name="pin"
            className="wf-input wf-pin-input pr-12"
            type={showPin ? "text" : "password"}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\s/g, "").slice(0, 5))}
            placeholder="•••••"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={5}
            inputMode="text"
            aria-invalid={Boolean(fieldErrors.pin)}
            aria-describedby={fieldErrors.pin ? `${pinId}-error` : undefined}
            required
          />
          <button
            type="button"
            onClick={() => setShowPin((value) => !value)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-[6px] px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-white/45 transition hover:bg-white/10 hover:text-white"
            aria-label={showPin ? "Hide PIN" : "Show PIN"}
          >
            {showPin ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.pin ? (
          <p id={`${pinId}-error`} className="mt-1.5 text-[12px] text-red-300">
            {fieldErrors.pin}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-white/30">Exactly 5 characters — letters, numbers or symbols.</p>
        )}
      </div>

      {isSignUp ? (
        <div>
          <label className="wf-label" htmlFor={confirmId}>
            Confirm PIN
          </label>
          <input
            id={confirmId}
            name="confirmPin"
            className="wf-input wf-pin-input"
            type={showPin ? "text" : "password"}
            value={confirmPin}
            onChange={(event) => setConfirmPin(event.target.value.replace(/\s/g, "").slice(0, 5))}
            placeholder="•••••"
            autoComplete="new-password"
            maxLength={5}
            aria-invalid={Boolean(fieldErrors.confirmPin)}
            required
          />
          {fieldErrors.confirmPin ? (
            <p className="mt-1.5 text-[12px] text-red-300">{fieldErrors.confirmPin}</p>
          ) : null}
        </div>
      ) : null}

      {isSignUp ? (
        <div className="rounded-[8px] border border-white/[0.10] bg-white/[0.03] px-3 py-2.5 text-[12px] leading-relaxed text-white/55">
          <strong className="font-semibold text-white/80">Remember this PIN.</strong> It is your only credential —
          there is no email address to reset it with.
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="wf-interactive mt-2 flex w-full items-center justify-center gap-2 rounded-[8px] border border-white bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0a0a0a] hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/20 border-t-black" />
            {isSignUp ? "Creating your WebFold…" : "Unlocking…"}
          </>
        ) : isSignUp ? (
          "Create my WebFold"
        ) : (
          "Open my WebFold"
        )}
      </button>

      <p className="text-center text-[13px] text-white/45">
        {isSignUp ? (
          <>
            Already have a PIN?{" "}
            <Link href="/login" className="font-medium text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">
              Log in
            </Link>
          </>
        ) : (
          <>
            First time here?{" "}
            <Link href="/" className="font-medium text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
