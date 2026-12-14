import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMenu } from "@/lib/store";
import { MenuClient } from "./s/[slug]/MenuClient";

export const dynamic = "force-dynamic";

// The first screen is the menu: people who scan the QR came to pick food.
const STAND = process.env.DEFAULT_STAND ?? "demo";

export default function Home() {
  const menu = getMenu(STAND);
  if (!menu) notFound();
  return (
    <Suspense>
      <MenuClient menu={menu} home />
    </Suspense>
  );
}
