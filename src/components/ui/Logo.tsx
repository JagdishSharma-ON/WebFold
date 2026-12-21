export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-white/20 bg-white text-black ${className}`}
      aria-hidden="true"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <rect x="1.6" y="2.4" width="12.8" height="3.1" rx="1" stroke="currentColor" strokeWidth="1.4" />
        <rect x="1.6" y="7.05" width="12.8" height="3.1" rx="1" stroke="currentColor" strokeWidth="1.4" />
        <rect x="1.6" y="11.7" width="7.6" height="2.4" rx="1.2" fill="currentColor" />
      </svg>
    </span>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`text-[15px] font-semibold tracking-[-0.02em] ${className}`}>
      Web<span className="text-white/45">Fold</span>
    </span>
  );
}
