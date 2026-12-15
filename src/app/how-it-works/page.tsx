import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { getMenu, syncIn } from "@/lib/store";
import { Walkthrough } from "./Walkthrough";

export const dynamic = "force-dynamic";
export const metadata = { title: "How it works · Shawarma Girls" };

export default async function HowItWorks() {
  await syncIn();
  const menu = getMenu(process.env.DEFAULT_STAND ?? "demo");
  if (!menu) notFound();
  return (
    <>
      <SiteHeader on="how" />
      <main className="page" style={{ maxWidth: 1100 }}>
        <section className="page-hero">
          <h1 className="display">
            Try it <em>yourself</em>.
          </h1>
          <p className="lede">Tap through a practice order on the phone below. Follow the hand. It takes about 30 seconds, and nothing is sent.</p>
        </section>
        <Walkthrough menu={menu} />
        <SiteFooter b={menu.business} />
      </main>
    </>
  );
}
