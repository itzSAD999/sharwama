import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMenu, syncIn } from "@/lib/store";
import { MenuClient } from "./MenuClient";

export const dynamic = "force-dynamic";

export default async function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  await syncIn();
  const { slug } = await params;
  const menu = getMenu(slug);
  if (!menu) notFound();
  return (
    <Suspense>
      <MenuClient menu={menu} />
    </Suspense>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const menu = getMenu(slug);
  return { title: menu ? `${menu.business.name} · Menu` : "Menu" };
}
