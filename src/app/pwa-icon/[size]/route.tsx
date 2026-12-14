import { ImageResponse } from "next/og";

// App icon: the Shawarma Girls mark on the brand's near-black.
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size: raw } = await ctx.params;
  const size = raw === "512" ? 512 : 192;
  const s = size * 0.78;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#141414" }}>
        <svg width={s} height={s} viewBox="0 0 48 48">
          <path d="M14.5 21.5 33.5 21.5 26.4 40.2a2.6 2.6 0 0 1-4.8 0Z" fill="#C6F432" />
          <path d="M17.2 27.6h13.6M19.6 33.6h8.8" stroke="#141414" strokeWidth="1.6" strokeLinecap="round" opacity=".35" />
          <path d="M13 21.8c0-5.4 4.9-9.8 11-9.8s11 4.4 11 9.8Z" fill="#FFB596" />
          <circle cx="19.5" cy="17.6" r="2.1" fill="#E5484D" />
          <circle cx="26.6" cy="15.6" r="1.9" fill="#7BC86C" />
          <circle cx="29.6" cy="19.4" r="1.6" fill="#FFDC75" />
          <circle cx="22.6" cy="20" r="1.4" fill="#7BC86C" />
          <path d="M37.5 9.5l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z" fill="#fff" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
