/** Shawarma Girls mark: a wrapped shawarma in a round badge. */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="24" r="24" fill="#141414" />
      {/* wrap paper */}
      <path d="M14.5 21.5 33.5 21.5 26.4 40.2a2.6 2.6 0 0 1-4.8 0Z" fill="#C6F432" />
      <path d="M17.2 27.6h13.6M19.6 33.6h8.8" stroke="#141414" strokeWidth="1.6" strokeLinecap="round" opacity=".35" />
      {/* filling */}
      <path d="M13 21.8c0-5.4 4.9-9.8 11-9.8s11 4.4 11 9.8Z" fill="#FFB596" />
      <circle cx="19.5" cy="17.6" r="2.1" fill="#E5484D" />
      <circle cx="26.6" cy="15.6" r="1.9" fill="#7BC86C" />
      <circle cx="29.6" cy="19.4" r="1.6" fill="#FFDC75" />
      <circle cx="22.6" cy="20" r="1.4" fill="#7BC86C" />
      {/* sparkle */}
      <path d="M37.5 9.5l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 40, dark = false, sub }: { size?: number; dark?: boolean; sub?: string }) {
  return (
    <span className={`logo ${dark ? "on-dark" : ""}`}>
      <LogoMark size={size} />
      <span className="logo-words">
        <b>
          Shawarma<i>Girls</i>
        </b>
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}
