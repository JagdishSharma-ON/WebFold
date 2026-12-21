import type { ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/ui/Logo";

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
    <main
      className="relative flex min-h-dvh flex-col bg-[#0a0a0a] text-[#fafafa] lg:flex-row"
      style={{ ["--wf-bg" as string]: "#0a0a0a", ["--wf-text" as string]: "#fafafa", ["--wf-radius" as string]: "12px" }}
    >
      {/* Brand column */}
      <section className="relative hidden flex-1 flex-col justify-between border-r border-white/[0.08] p-10 lg:flex xl:p-14">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <Wordmark />
        </div>

        <div className="max-w-[26rem]">
          <h1 className="text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.03em] xl:text-[3.1rem]">
            Every link you keep,
            <br />
            <span className="text-white/40">filed where you can find it.</span>
          </h1>
          <p className="mt-6 max-w-[24rem] text-[13.5px] leading-relaxed text-white/50">
            Nested categories for the things you actually use — School, then Subjects, then Mathematics. Each
            bookmark is a square you can colour, label and drag into place.
          </p>

          <ul className="mt-10 space-y-3 border-t border-white/[0.08] pt-6 text-[13px] text-white/60">
            {[
              "Unlimited nested categories",
              "Automatic favicons and file-type icons",
              "One username, one 5-character PIN",
              "Your own background, borders and motion",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span aria-hidden="true" className="mt-[0.55rem] h-px w-3 shrink-0 bg-white/30" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[11px] uppercase tracking-[0.14em] text-white/25">Supabase Postgres · sessions end on log out</p>
      </section>

      {/* Form column */}
      <section className="flex flex-1 items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-[26rem]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <LogoMark />
            <Wordmark />
          </div>

          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/35">{eyebrow}</p>
          <h2 className="mt-2 text-[26px] font-semibold tracking-[-0.02em]">{title}</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-white/45">{subtitle}</p>

          <div className="mt-8">{children}</div>
          <div className="mt-8 border-t border-white/[0.08] pt-5 text-[12.5px] leading-relaxed text-white/40">
            {footer}
          </div>
        </div>
      </section>
    </main>
  );
}
