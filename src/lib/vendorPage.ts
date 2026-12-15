import "server-only";
import { redirect } from "next/navigation";
import type { Me } from "@/components/vendor/VShell";
import { getSession } from "./session";
import { getBusiness, syncIn } from "./store";

/** For staff pages: the signed-in person, or off to the PIN screen. */
export async function requireMe(): Promise<{ me: Me; businessId: string; staffId: string }> {
  await syncIn();
  const s = await getSession();
  const b = s && getBusiness(s.businessId);
  if (!s || !b) redirect("/v/login");
  return { me: { name: s.name, role: s.role, businessName: b.name }, businessId: s.businessId, staffId: s.staffId };
}
