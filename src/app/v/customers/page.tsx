import { VShell } from "@/components/vendor/VShell";
import { listCustomers } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { CustomersClient } from "./CustomersClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers · Shawarma Girls" };

export default async function CustomersPage() {
  const { me, businessId } = await requireMe();
  return (
    <VShell me={me} on="customers" title="Credit" back="/v">
      <CustomersClient initial={listCustomers(businessId)} />
    </VShell>
  );
}
