import { useId } from "react";

// Hand-drawn SVG food illustrations in the soft "3D render" style of the
// reference shots. Lightweight (no image downloads) so the menu stays fast on
// weak data. A real photo (imageUrl) replaces them when the stand has one.

export type ArtKind =
  | "shawarma-chicken"
  | "shawarma-beef"
  | "shawarma-mixed"
  | "shawarma-sausage"
  | "fries"
  | "fries-loaded"
  | "sobolo"
  | "cola";

export function FoodArt({ kind, className, style }: { kind: string; className?: string; style?: React.CSSProperties }) {
  const id = useId().replace(/:/g, "");
  const k = kind as ArtKind;
  let body: React.ReactNode;
  if (k.startsWith("shawarma")) body = <Shawarma id={id} meat={k.split("-")[1] ?? "chicken"} />;
  else if (k.startsWith("fries")) body = <Fries id={id} loaded={k === "fries-loaded"} />;
  else if (k === "sobolo") body = <Bottle id={id} />;
  else if (k === "cola") body = <Can id={id} />;
  else body = <Shawarma id={id} meat="chicken" />;
  return (
    <svg viewBox="0 0 200 200" className={className} style={style} aria-hidden>
      <defs>
        <filter id={`${id}blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <ellipse cx="102" cy="184" rx="54" ry="8" fill="rgba(40,20,0,.28)" filter={`url(#${id}blur)`} />
      {body}
    </svg>
  );
}

const MEAT: Record<string, [string, string]> = {
  chicken: ["#f0b35a", "#c27628"],
  beef: ["#a35a34", "#5f2c16"],
  sausage: ["#e9a44f", "#b86a22"],
  mixed: ["#f0b35a", "#7a3a1d"],
};

function Shawarma({ id, meat }: { id: string; meat: string }) {
  const [m1, m2] = MEAT[meat] ?? MEAT.chicken;
  const chunks: [number, number, number, number, number][] = [
    [70, 40, 22, 14, -14],
    [92, 33, 24, 15, 8],
    [114, 41, 20, 14, 22],
    [84, 50, 21, 13, -4],
    [104, 52, 19, 12, 12],
  ];
  return (
    <g transform="rotate(-16 100 110)">
      <defs>
        <linearGradient id={`${id}pita`} x1="0" x2="1">
          <stop offset="0" stopColor="#c98436" />
          <stop offset=".35" stopColor="#f5c983" />
          <stop offset=".7" stopColor="#e4a95c" />
          <stop offset="1" stopColor="#b8742c" />
        </linearGradient>
        <linearGradient id={`${id}paper`} x1="0" x2="1">
          <stop offset="0" stopColor="#d9d5ce" />
          <stop offset=".3" stopColor="#ffffff" />
          <stop offset=".75" stopColor="#f1eee9" />
          <stop offset="1" stopColor="#cfcac2" />
        </linearGradient>
        <linearGradient id={`${id}meat`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={m1} />
          <stop offset="1" stopColor={m2} />
        </linearGradient>
        <linearGradient id={`${id}meat2`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a35a34" />
          <stop offset="1" stopColor="#5f2c16" />
        </linearGradient>
        <radialGradient id={`${id}let`} cx=".4" cy=".3" r=".8">
          <stop offset="0" stopColor="#b6e36b" />
          <stop offset="1" stopColor="#4f9a2a" />
        </radialGradient>
      </defs>
      {/* pita */}
      <path d="M64 72 Q64 60 76 58 L124 58 Q136 60 136 72 L131 168 Q100 184 69 168 Z" fill={`url(#${id}pita)`} />
      <g stroke="#8a4f1c" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round">
        <path d="M74 84 L92 80" />
        <path d="M104 78 L124 75" />
        <path d="M78 98 L98 95" />
      </g>
      {/* lettuce */}
      <path
        d="M58 72 q2 -16 16 -12 q4 -16 20 -9 q8 -14 22 -3 q14 -8 18 8 q12 4 8 16 q-6 8 -16 4 q-10 8 -22 2 q-10 6 -22 0 q-14 4 -24 -6z"
        fill={`url(#${id}let)`}
      />
      {/* meat */}
      {chunks.map(([x, y, w, h, r], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width={w}
          height={h}
          rx="5"
          transform={`rotate(${r} ${x + w / 2} ${y + h / 2})`}
          fill={`url(#${id}${meat === "mixed" && i % 2 ? "meat2" : "meat"})`}
        />
      ))}
      {meat === "sausage" &&
        [
          [80, 44],
          [118, 50],
        ].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="8" fill="#c9524a" />
            <circle cx={x} cy={y} r="5.5" fill="#e98a80" />
          </g>
        ))}
      {/* tomato */}
      {[
        [101, 60],
        [76, 62],
        [126, 60],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="7" fill="#d9352b" />
          <circle cx={x} cy={y} r="4.5" fill="#ff7b6a" />
        </g>
      ))}
      {/* sauce */}
      <path d="M66 46 q9 8 16 -1 q8 -10 15 1 q7 10 15 0 q7 -8 13 2" fill="none" stroke="#fffaf0" strokeWidth="4.5" strokeLinecap="round" />
      {/* pepper flecks */}
      {[
        [86, 38],
        [110, 34],
        [96, 46],
        [122, 46],
        [74, 52],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.8" fill="#c2141d" />
      ))}
      {/* paper wrap */}
      <path d="M61 116 L139 107 L133 168 Q100 186 67 168 Z" fill={`url(#${id}paper)`} />
      <path d="M61 116 L139 107 l-1 8 L62 124z" fill="#000" opacity=".06" />
      <path d="M62.6 132 L137.6 123.5 L136.8 134 L63.3 142.5Z" fill="#e5484d" />
      <circle cx="100" cy="153" r="9" fill="#121212" />
      <text x="100" y="157.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#c6f432" fontFamily="sans-serif">
        S
      </text>
      {/* highlight */}
      <path d="M72 66 L69 160" stroke="#fff" strokeOpacity=".35" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

function Fries({ id, loaded }: { id: string; loaded: boolean }) {
  const sticks: [number, number, number][] = [
    [72, 40, -10],
    [84, 30, -5],
    [96, 24, 0],
    [108, 28, 4],
    [120, 36, 9],
    [90, 44, -2],
    [114, 46, 6],
    [78, 54, -8],
    [102, 50, 2],
  ];
  return (
    <g transform="rotate(-8 100 110)">
      <defs>
        <linearGradient id={`${id}fry`} x1="0" x2="1">
          <stop offset="0" stopColor="#f2a52a" />
          <stop offset=".5" stopColor="#ffd86a" />
          <stop offset="1" stopColor="#e89422" />
        </linearGradient>
        <linearGradient id={`${id}box`} x1="0" x2="1">
          <stop offset="0" stopColor="#b8161c" />
          <stop offset=".4" stopColor="#ef3b3f" />
          <stop offset="1" stopColor="#a5131a" />
        </linearGradient>
      </defs>
      {sticks.map(([x, y, r], i) => (
        <rect key={i} x={x} y={y} width="11" height="80" rx="3" fill={`url(#${id}fry)`} transform={`rotate(${r} ${x + 5} ${y + 40})`} />
      ))}
      <path d="M58 96 Q100 112 142 96 L131 172 Q100 184 69 172 Z" fill={`url(#${id}box)`} />
      <path d="M58 96 Q100 112 142 96 l-1.5 9 Q100 121 59.5 105z" fill="#000" opacity=".12" />
      <circle cx="100" cy="142" r="14" fill="#fff" />
      <text x="100" y="148.5" textAnchor="middle" fontSize="18" fontWeight="800" fill="#e5484d" fontFamily="sans-serif">
        S
      </text>
      <path d="M68 108 L76 166" stroke="#fff" strokeOpacity=".3" strokeWidth="4" strokeLinecap="round" />
      {loaded && (
        <>
          <path d="M66 50 q10 10 18 0 q8 -10 16 2 q8 10 16 -2 q8 -8 16 4" fill="none" stroke="#fff4e0" strokeWidth="6" strokeLinecap="round" />
          <path d="M70 62 q10 8 18 -2 q8 -8 16 2 q8 8 14 -2" fill="none" stroke="#e5484d" strokeWidth="4" strokeLinecap="round" />
          {[
            [82, 44],
            [104, 40],
            [118, 52],
            [92, 58],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2.5" fill="#3f8f2a" />
          ))}
        </>
      )}
    </g>
  );
}

function Bottle({ id }: { id: string }) {
  return (
    <g transform="rotate(10 100 110)">
      <defs>
        <linearGradient id={`${id}liq`} x1="0" x2="1">
          <stop offset="0" stopColor="#5e0a1f" />
          <stop offset=".45" stopColor="#c2183f" />
          <stop offset="1" stopColor="#6d0c24" />
        </linearGradient>
      </defs>
      <rect x="88" y="16" width="24" height="16" rx="4" fill="#1f1f1f" />
      <path d="M90 32 L110 32 L110 56 Q134 70 134 96 L134 164 Q134 178 120 178 L80 178 Q66 178 66 164 L66 96 Q66 70 90 56 Z" fill={`url(#${id}liq)`} />
      <rect x="66" y="104" width="68" height="44" fill="#fff4e3" />
      <circle cx="100" cy="126" r="13" fill="#d9235a" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="100" cy="117" rx="5" ry="8" fill="#ff5c8a" transform={`rotate(${a} 100 126)`} />
      ))}
      <circle cx="100" cy="126" r="4" fill="#ffd45c" />
      <path d="M76 80 Q72 96 74 164" stroke="#fff" strokeOpacity=".35" strokeWidth="5" fill="none" strokeLinecap="round" />
    </g>
  );
}

function Can({ id }: { id: string }) {
  return (
    <g transform="rotate(-10 100 110)">
      <defs>
        <linearGradient id={`${id}can`} x1="0" x2="1">
          <stop offset="0" stopColor="#9e0e14" />
          <stop offset=".35" stopColor="#ef2a30" />
          <stop offset=".6" stopColor="#d71a20" />
          <stop offset="1" stopColor="#8c0b10" />
        </linearGradient>
        <linearGradient id={`${id}lid`} x1="0" x2="1">
          <stop offset="0" stopColor="#9a9a9a" />
          <stop offset=".5" stopColor="#f2f2f2" />
          <stop offset="1" stopColor="#8e8e8e" />
        </linearGradient>
      </defs>
      <path d="M68 44 Q68 36 76 34 L124 34 Q132 36 132 44 L132 166 Q132 176 122 178 L78 178 Q68 176 68 166 Z" fill={`url(#${id}can)`} />
      <ellipse cx="100" cy="36" rx="30" ry="7" fill={`url(#${id}lid)`} />
      <path d="M68 110 Q86 92 100 108 T132 100 L132 116 Q116 126 100 118 T68 126 Z" fill="#fff" />
      <path d="M80 46 L80 168" stroke="#fff" strokeOpacity=".4" strokeWidth="6" strokeLinecap="round" />
      {[
        [90, 64],
        [114, 76],
        [104, 146],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.5" fill="#fff" opacity=".55" />
      ))}
    </g>
  );
}
