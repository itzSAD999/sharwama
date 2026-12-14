import type { Viewport } from "next";

export const viewport: Viewport = { themeColor: "#0f0f0f" };
export const metadata = { title: "Shawarma Girls · Staff" };

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return <div className="vendor">{children}</div>;
}
