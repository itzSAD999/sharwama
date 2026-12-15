// Mobile-money network marks drawn as small SVG badges in each brand's colours,
// to show which wallets are accepted. Swap for official artwork if the stand
// gets it from the networks' merchant kits.

export function MtnMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 48 32" role="img" aria-label="MTN MoMo">
      <rect width="48" height="32" rx="8" fill="#FFCB05" />
      <ellipse cx="24" cy="16" rx="19" ry="11" fill="none" stroke="#141414" strokeWidth="2.4" />
      <text x="24" y="20.5" textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontSize="12" fill="#141414">
        MTN
      </text>
    </svg>
  );
}

export function TelecelMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 48 32" role="img" aria-label="Telecel Cash">
      <rect width="48" height="32" rx="8" fill="#E30613" />
      <circle cx="12.5" cy="16" r="6.5" fill="none" stroke="#fff" strokeWidth="2.6" />
      <circle cx="12.5" cy="16" r="2" fill="#fff" />
      <text x="31.5" y="20" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="10.5" fill="#fff">
        telecel
      </text>
    </svg>
  );
}

export function AtMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 48 32" role="img" aria-label="AT Money">
      <rect width="48" height="32" rx="8" fill="#0A4DA2" />
      <path d="M8 24 14.5 8h3L24 24h-3.4l-1.4-3.8h-6.4L11.4 24Zm5.9-6.8h4.2L16 11.6Z" fill="#fff" />
      <path d="M25 8h14v3.2h-5.3V24h-3.4V11.2H25Z" fill="#E4002B" />
    </svg>
  );
}

/**
 * Official logos: put the networks' own artwork (from their merchant kits) in
 * public/brands as mtn-momo.png, telecel-cash.png and at-money.png and set
 * NEXT_PUBLIC_BRAND_LOGOS=1. Until then the drawn badges above are shown.
 */
const OFFICIAL = process.env.NEXT_PUBLIC_BRAND_LOGOS === "1";
const FILES = [
  ["mtn-momo.png", "MTN MoMo"],
  ["telecel-cash.png", "Telecel Cash"],
  ["at-money.png", "AT Money"],
] as const;

export function NetLogos({ size = 28 }: { size?: number }) {
  return (
    <span className="netlogos" aria-label="MTN MoMo, Telecel Cash and AT Money accepted">
      {OFFICIAL ? (
        FILES.map(([file, label]) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={file} src={`/brands/${file}`} alt={label} height={size} style={{ height: size, width: "auto", borderRadius: 6 }} />
        ))
      ) : (
        <>
          <MtnMark size={size} />
          <TelecelMark size={size} />
          <AtMark size={size} />
        </>
      )}
    </span>
  );
}

/** Cash, as a small banknote badge. */
export function CashMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 48 32" role="img" aria-label="Cash">
      <rect width="48" height="32" rx="8" fill="#2F9E5B" />
      <rect x="6" y="8" width="36" height="16" rx="3" fill="none" stroke="#fff" strokeWidth="2" />
      <circle cx="24" cy="16" r="4.5" fill="none" stroke="#fff" strokeWidth="2" />
      <text x="24" y="18.6" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="7" fill="#fff">
        ₵
      </text>
    </svg>
  );
}
