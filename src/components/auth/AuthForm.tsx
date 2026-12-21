"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { logInSchema, signUpSchema } from "@/lib/validation";

type Mode = "signup" | "login";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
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
      await apiFetch(isSignUp ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, pin }),
      });
      router.replace("/app");
      router.refresh();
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
          className="flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/12 px-3 py-2.5 text-sm text-rose-100"
        >
          <span aria-hidden="true">⚠️</span>
          <span>{formError}</span>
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
          <p id={`${usernameId}-error`} className="mt-1.5 text-xs text-rose-300">
            {fieldErrors.username}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-white/35">Not case sensitive — “Ana” and “ana” are the same.</p>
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
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs text-white/55 transition hover:bg-white/10 hover:text-white"
            aria-label={showPin ? "Hide PIN" : "Show PIN"}
          >
            {showPin ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.pin ? (
          <p id={`${pinId}-error`} className="mt-1.5 text-xs text-rose-300">
            {fieldErrors.pin}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-white/35">Exactly 5 characters — letters, numbers or symbols.</p>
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
            <p className="mt-1.5 text-xs text-rose-300">{fieldErrors.confirmPin}</p>
          ) : null}
        </div>
      ) : null}

      {isSignUp ? (
        <div className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
          <strong className="font-semibold">Remember this PIN.</strong> It is your only credential — there is no
          email address to reset it with. Keep it somewhere safe.
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="wf-interactive mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {isSignUp ? "Creating your WebFold…" : "Unlocking…"}
          </>
        ) : isSignUp ? (
          "Create my WebFold"
        ) : (
          "Open my WebFold"
        )}
      </button>

      <p className="text-center text-sm text-white/55">
        {isSignUp ? (
          <>
            Already have a PIN?{" "}
            <Link href="/login" className="font-semibold text-violet-300 underline-offset-4 hover:underline">
              Log in
            </Link>
          </>
        ) : (
          <>
            First time here?{" "}
            <Link href="/" className="font-semibold text-violet-300 underline-offset-4 hover:underline">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
