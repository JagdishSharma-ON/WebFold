import type { ReactNode } from "react";

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="relative flex min-h-dvh flex-col lg:flex-row" style={{ ["--wf-accent" as string]: "#8b5cf6" }}>
      <div className="wf-backdrop" aria-hidden="true">
        <div className="wf-backdrop__glow" />
        <div className="wf-backdrop__scrim" />
      </div>

      {/* Brand side */}
      <section className="relative z-10 hidden flex-1 flex-col justify-between p-10 lg:flex xl:p-14">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-sky-400 text-xl shadow-lg shadow-violet-900/40">
            🗂️
          </span>
          <span className="text-lg font-semibold tracking-tight">WebFold</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            Every good link,
            <br />
            <span className="bg-gradient-to-r from-violet-300 to-sky-300 bg-clip-text text-transparent">
              one fold away.
            </span>
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-white/60">
            Nest folders as deep as you like — School → Subjects → Mathematics. Drop in colour-coded squares
            for PDFs, videos and sites. Reorder by dragging. Make it look exactly how you want.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-white/70">
            {[
              ["🧬", "Unlimited nested categories"],
              ["🎨", "Themes, blur, borders and bounce"],
              ["🔒", "One username, one 5-character PIN"],
            ].map(([icon, label]) => (
              <li key={label} className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-xl border border-white/10 bg-white/5">
                  {icon}
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-white/35">Built on Supabase Postgres · sessions end when you log out</p>
      </section>

      {/* Form side */}
      <section className="relative z-10 flex flex-1 items-center justify-center p-4 py-10 sm:p-8">
        <div className="wf-glass w-full max-w-md p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-400 text-lg">
              🗂️
            </span>
            <span className="text-base font-semibold tracking-tight">WebFold</span>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300/80">{eyebrow}</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/55">{subtitle}</p>

          <div className="mt-6">{children}</div>
          <div className="mt-6 border-t border-white/10 pt-4 text-sm text-white/60">{footer}</div>
        </div>
      </section>
    </main>
  );
}
