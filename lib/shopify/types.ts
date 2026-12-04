import type { Cadence, Variant } from "../data/products";

export type CartLine = Variant & { handle: string; cadence: Cadence | null; quantity: number };
export type Money = { amount: string; currencyCode: string };
export type CatalogVariant = Variant & {
  handle: string;
  id: string;
  available: boolean;
  price: Money;
  plans: Partial<Record<Cadence, { id: string; price: Money }>>;
};
export type CartSummary = {
  totalQuantity: number;
  subtotal: Money;
  checkoutUrl: string;
  lines: { selection: CartLine; unitPrice: Money }[];
};

export function selectionKey(line: Pick<CartLine, "handle" | "size" | "grind" | "cadence">): string {
  return JSON.stringify([line.handle, line.size, line.grind, line.cadence]);
}

export function formatMoney(value: Money): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: value.currencyCode }).format(Number(value.amount));
}
