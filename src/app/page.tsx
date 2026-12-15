import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMenu, syncIn } from "@/lib/store";
import { MenuClient } from "./s/[slug]/MenuClient";

export const dynamic = "force-dynamic";

// The first screen is the menu: people who scan the QR came to pick food.
const STAND = process.env.DEFAULT_STAND ?? "demo";

export default async function Home() {
  await syncIn();
  const menu = getMenu(STAND);
  if (!menu) notFound();
  return (
    <Suspense>
      <MenuClient menu={menu} home />
    </Suspense>
  );
}
