import { notFound } from "next/navigation";
import { VShell } from "@/components/vendor/VShell";
import { OrderError } from "@/lib/orders/machine";
import { getCustomerDetail } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { CustomerClient } from "../CustomersClient";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { me, businessId } = await requireMe();
  const { id } = await params;
  let d;
  try {
    d = getCustomerDetail(businessId, id);
  } catch (e) {
    if (e instanceof OrderError) notFound();
    throw e;
  }
  return (
    <VShell me={me} on="customers" title={d.customer.name} back="/v/customers">
      <CustomerClient initial={d} owner={me.role === "owner"} businessName={me.businessName} />
    </VShell>
  );
}
