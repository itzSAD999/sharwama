import type { Business, ItemVariant, MenuItem, Modifier, Staff } from "../types";
import { hashPin } from "./pin";

export const DEMO_BUSINESS_ID = "b0000000-0000-4000-8000-000000000001";

export function seed() {
  const businesses: Business[] = [
    {
      id: DEMO_BUSINESS_ID,
      slug: "demo",
      name: "Shawarma Girls",
      momoMerchantId: "123456",
      momoNumber: "024 000 0000",
      momoAccountName: "Shawarma Girls",
      onlinePaymentsEnabled: false,
      isOpen: true,
      qrOrdersPaused: false,
      timezone: "Africa/Accra",
      phone: "024 000 0000",
      refPrefix: "SHW",
      onlineFeePesewas: 50,
      billingPlan: "trial",
      perOrderFeePesewas: 20,
      tagline: "Hot shawarma, without the queue.",
      location: "Opposite the main gate, by the bus stop",
      hours: "Mon – Sat · 11:00 – 23:00",
      staffWaiveLimitPesewas: 500,
      defaultCreditLimitPesewas: 5000,
    },
  ];

  // Dev-only PINs. Owner 1234, staff 5678.
  const staff: Staff[] = [
    { id: "s0000000-0000-4000-8000-000000000001", businessId: DEMO_BUSINESS_ID, name: "Ama", role: "owner", pinHash: hashPin("1234") },
    { id: "s0000000-0000-4000-8000-000000000002", businessId: DEMO_BUSINESS_ID, name: "Kojo", role: "staff", pinHash: hashPin("5678") },
  ];

  const menuItems: MenuItem[] = [];
  const variants: ItemVariant[] = [];
  let n = 0;
  // Photos: free Pexels licence (commercial use, no attribution needed),
  // saved in public/images/menu. Swap for the stand's own photos before launch.
  const add = (
    name: string,
    category: string,
    description: string,
    art: string,
    photo: string,
    tint: MenuItem["tint"],
    featured: boolean,
    sizes: [string, number][],
  ) => {
    n++;
    const id = `m0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    const emoji = category === "Drinks" ? "🥤" : category === "Fries" ? "🍟" : "🌯";
    menuItems.push({
      id,
      businessId: DEMO_BUSINESS_ID,
      name,
      category,
      description,
      emoji,
      art,
      imageUrl: `/images/menu/${photo}.jpg`,
      tint,
      isAvailable: true,
      isFeatured: featured,
      sortOrder: n,
    });
    sizes.forEach(([label, cedis], i) => variants.push({ id: `v${n}-${i}`, menuItemId: id, label, pricePesewas: cedis * 100 }));
  };

  add("Chicken Shawarma", "Shawarma", "Grilled chicken, cabbage, mayo and pepper in warm pita.", "shawarma-chicken", "chicken", "peach", true, [["Small", 35], ["Big", 50], ["Special", 65]]);
  add("Beef Shawarma", "Shawarma", "Spiced beef strips with fresh veg and garlic sauce.", "shawarma-beef", "beef", "lavender", true, [["Small", 40], ["Big", 55], ["Special", 70]]);
  add("Mixed Shawarma", "Shawarma", "Chicken and beef together, double the flavour.", "shawarma-mixed", "mixed", "lime", true, [["Big", 60], ["Special", 75]]);
  add("Sausage Shawarma", "Shawarma", "Chicken with sliced sausage and extra cheese.", "shawarma-sausage", "sausage", "butter", false, [["Small", 38], ["Big", 52]]);
  add("Loaded Fries", "Fries", "Crispy fries with shawarma sauce.", "fries-loaded", "loaded-fries", "butter", false, [["Regular", 25]]);
  add("Plain Fries", "Fries", "Crispy and salted.", "fries", "fries", "sky", false, [["Regular", 18]]);
  add("Sobolo", "Drinks", "Chilled hibiscus with ginger.", "sobolo", "sobolo", "peach", false, [["Bottle", 10]]);
  add("Coca-Cola", "Drinks", "Ice cold, 350ml.", "cola", "cola", "mint", false, [["Can", 12]]);
  add("Shawarma Combo", "Combos", "Big chicken shawarma, plain fries and a cold Sobolo.", "shawarma-chicken", "chicken", "mint", false, [["Combo", 70]]);

  // Item chips (spec §7): at most 6–8, most-used first. Vendor cards show
  // them in a fixed order: pepper, then sauces, then extras, then prep.
  const chips: [string, number, Modifier["group"]][] = [
    ["No pepper", 0, "pepper"],
    ["Extra pepper", 0, "pepper"],
    ["No mayo", 0, "sauce"],
    ["Extra cheese", 300, "extra"],
    ["Extra sausage", 500, "extra"],
    ["Well toasted", 0, "prep"],
    ["Cut in two", 0, "prep"],
  ];
  const modifiers: Modifier[] = chips.map(([label, delta, group], i) => ({
    id: `d0000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    businessId: DEMO_BUSINESS_ID,
    label,
    priceDeltaPesewas: delta,
    group,
    sortOrder: i,
  }));

  return { businesses, staff, menuItems, variants, modifiers };
}
