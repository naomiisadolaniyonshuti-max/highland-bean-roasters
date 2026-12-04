import { products, type Cadence } from "../data/products";
import { selectionKey, type CartLine, type CatalogVariant, type CartSummary, type Money } from "./types";

export class ShopError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

function config() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN || process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN;
  const version = process.env.SHOPIFY_STOREFRONT_API_VERSION || "2026-10";
  const token = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
  if (!domain || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(domain) || domain === "your-store.myshopify.com" || !token || token === "your-storefront-access-token" || !/^\d{4}-(01|04|07|10)$/.test(version)) {
    throw new ShopError("Online ordering is not configured. Please contact the roastery.", 503);
  }
  return { domain, version, token };
}

async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const { domain, version, token } = config();
  const response = await fetch(`https://${domain}/api/${version}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": token },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new ShopError("Shopify is unavailable. Please try again.", 502);
  const result = await response.json() as { data?: T; errors?: { message: string }[] };
  if (result.errors?.length || !result.data) {
    console.error("Shopify GraphQL request failed:", result.errors?.map((error) => error.message));
    throw new ShopError("Shopify could not process this request. Please contact the roastery.", 502);
  }
  return result.data;
}

type Policy = { interval?: string; intervalCount?: number };
type Allocation = {
  priceAdjustments: { price: Money }[];
  sellingPlan: {
    id: string; recurringDeliveries: boolean;
    deliveryPolicy: Policy; billingPolicy: Policy;
    priceAdjustments: { adjustmentValue: { adjustmentPercentage?: number } }[];
  };
};
type ShopifyVariant = {
  id: string; availableForSale: boolean; price: Money;
  selectedOptions: { name: string; value: string }[];
  sellingPlanAllocations: { nodes: Allocation[]; pageInfo: { hasNextPage: boolean } };
};
type ShopifyProduct = { variants: { nodes: ShopifyVariant[]; pageInfo: { hasNextPage: boolean } } };

export async function getCatalog(): Promise<CatalogVariant[]> {
  const fields = `variants(first: 100) {
    pageInfo { hasNextPage }
    nodes {
      id availableForSale price { amount currencyCode } selectedOptions { name value }
      sellingPlanAllocations(first: 100) {
        pageInfo { hasNextPage }
        nodes {
          priceAdjustments { price { amount currencyCode } }
          sellingPlan {
            id recurringDeliveries
            deliveryPolicy { ... on SellingPlanRecurringDeliveryPolicy { interval intervalCount } }
            billingPolicy { ... on SellingPlanRecurringBillingPolicy { interval intervalCount } }
            priceAdjustments { adjustmentValue { ... on SellingPlanPercentagePriceAdjustment { adjustmentPercentage } } }
          }
        }
      }
    }
  }`;
  const data = await graphql<Record<string, ShopifyProduct | null>>(`query Catalog {
    ${products.map((p, index) => `p${index}: product(handle: "${p.handle}") { ${fields} }`).join("\n")}
  }`);
  return products.flatMap((product, index) => {
    const remote = data[`p${index}`];
    if (!remote) return [];
    if (remote.variants.pageInfo.hasNextPage) throw new ShopError("The coffee catalog exceeds its configured variant limit. Please contact the roastery.", 503);
    const expectsDefault = product.variants.length === 1 && product.variants[0].size === null && product.variants[0].grind === null;
    const isDefault = (v: ShopifyVariant) => v.selectedOptions.length === 1 &&
      v.selectedOptions[0].name === "Title" && v.selectedOptions[0].value === "Default Title";
    if (expectsDefault && (remote.variants.nodes.length !== 1 || !isDefault(remote.variants.nodes[0]))) {
      throw new ShopError(`${product.name} no longer has only a default variant. Update the storefront options to match Shopify.`, 503);
    }
    return product.variants.flatMap(({ size, grind }): CatalogVariant[] => {
      const matches = remote.variants.nodes.filter((v) =>
        expectsDefault ? isDefault(v) : v.selectedOptions.length === 2 &&
        v.selectedOptions.some((o) => /^(bag size|size)$/i.test(o.name) && o.value === size) &&
        v.selectedOptions.some((o) => /^(grind size|grind)$/i.test(o.name) && o.value === grind));
      if (matches.length > 1) throw new ShopError(`Ambiguous Shopify options for ${product.name}.`, 503);
      const variant = matches[0];
      if (!variant) return [];
      if (variant.sellingPlanAllocations.pageInfo.hasNextPage) throw new ShopError("Too many subscription plans. Please contact the roastery.", 503);
      const plans: CatalogVariant["plans"] = {};
      if (product.subscribable) for (const allocation of variant.sellingPlanAllocations.nodes) {
        const plan = allocation.sellingPlan;
        const interval = plan.deliveryPolicy?.intervalCount;
        if (!plan.recurringDeliveries || plan.deliveryPolicy?.interval !== "WEEK" || !interval || ![2, 3, 4].includes(interval) ||
          plan.billingPolicy?.interval !== "WEEK" || plan.billingPolicy?.intervalCount !== interval ||
          !plan.priceAdjustments.length || !plan.priceAdjustments.every((a) => a.adjustmentValue.adjustmentPercentage === 10)) continue;
        const price = allocation.priceAdjustments[0]?.price;
        if (!price || price.currencyCode !== variant.price.currencyCode || Math.abs(Number(price.amount) - Math.round(Number(variant.price.amount) * 90) / 100) > 0.011) continue;
        const cadence = interval as Cadence;
        if (plans[cadence]) throw new ShopError(`Multiple 10% plans match ${product.name} every ${cadence} weeks. Keep one plan per interval.`, 503);
        plans[cadence] = { id: plan.id, price };
      }
      return [{ handle: product.handle, size, grind, id: variant.id, available: variant.availableForSale, price: variant.price, plans }];
    });
  });
}

export function validateLines(input: unknown): CartLine[] {
  if (!Array.isArray(input) || input.length > 100) throw new ShopError("Your cart contains too many items or is invalid.");
  const keys = new Set<string>();
  return input.map((value: unknown) => {
    if (!value || typeof value !== "object") throw new ShopError("A cart item is invalid.");
    const line = value as CartLine;
    const product = products.find((p) => p.handle === line.handle);
    if (!product || !product.variants.some((v) => v.size === line.size && v.grind === line.grind) ||
      !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99 ||
      (line.cadence !== null && (!product.subscribable || ![2, 3, 4].includes(line.cadence)))) {
      throw new ShopError("A cart item is invalid. Please remove it and add it again.");
    }
    const key = selectionKey(line);
    if (keys.has(key)) throw new ShopError("Duplicate cart items must be combined.");
    keys.add(key);
    return { handle: line.handle, size: line.size, grind: line.grind, quantity: line.quantity, cadence: line.cadence };
  });
}

type RemoteLine = {
  id: string; quantity: number;
  merchandise: { id: string };
  sellingPlanAllocation: { sellingPlan: { id: string } } | null;
  cost: { amountPerQuantity: Money };
};
type RemoteCart = {
  id: string; checkoutUrl: string; totalQuantity: number;
  cost: { subtotalAmount: Money };
  lines: { nodes: RemoteLine[]; pageInfo: { hasNextPage: boolean } };
};
const cartFields = `id checkoutUrl totalQuantity cost { subtotalAmount { amount currencyCode } }
  lines(first: 100) { pageInfo { hasNextPage } nodes {
    id quantity merchandise { ... on ProductVariant { id } }
    sellingPlanAllocation { sellingPlan { id } }
    cost { amountPerQuantity { amount currencyCode } }
  } }`;
type MutationResult = { cart: RemoteCart | null; userErrors: { message: string }[]; warnings?: { message: string }[] };

async function mutate(name: string, query: string, variables: Record<string, unknown>): Promise<RemoteCart> {
  const data = await graphql<Record<string, MutationResult>>(query, variables);
  const result = data[name];
  if (result.userErrors.length) throw new ShopError(result.userErrors.map((error) => error.message).join(" "));
  if (result.warnings?.length) throw new ShopError(result.warnings.map((warning) => warning.message).join(" "));
  if (!result.cart) throw new ShopError("Shopify did not return a cart.", 502);
  return result.cart;
}

export async function syncCart(input: unknown, cartId?: string): Promise<{ id: string; summary: CartSummary }> {
  const lines = validateLines(input);
  const catalog = await getCatalog();
  const desired = lines.map((line) => {
    const variant = catalog.find((v) => v.handle === line.handle && v.size === line.size && v.grind === line.grind);
    if (!variant?.available) throw new ShopError(`${line.handle}: this size and grind is unavailable.`);
    const plan = line.cadence ? variant.plans[line.cadence] : undefined;
    if (line.cadence && !plan) throw new ShopError(`The 10% subscription every ${line.cadence} weeks is unavailable for this coffee.`);
    return { merchandiseId: variant.id, quantity: line.quantity, ...(plan ? { sellingPlanId: plan.id } : {}) };
  });
  let cart: RemoteCart | null = null;
  if (cartId) {
    const data = await graphql<{ cart: RemoteCart | null }>(`query Cart($id: ID!) { cart(id: $id) { ${cartFields} } }`, { id: cartId });
    cart = data.cart;
    // Shopify returns null for expired or completed carts; rebuild from the validated saved selection.
  }
  if (!cart) {
    cart = await mutate("cartCreate", `mutation Create($input: CartInput!) {
      cartCreate(input: $input) { cart { ${cartFields} } userErrors { message } }
    }`, { input: { lines: desired } });
  } else {
    if (cart.lines.pageInfo.hasNextPage) throw new ShopError("This cart has too many lines. Please contact the roastery.");
    const same = (remote: RemoteLine, target: typeof desired[number]) => remote.merchandise.id === target.merchandiseId && (remote.sellingPlanAllocation?.sellingPlan.id || null) === (target.sellingPlanId || null);
    const removals = cart.lines.nodes.filter((remote) => !desired.some((target) => same(remote, target))).map((line) => line.id);
    const updates = cart.lines.nodes.flatMap((remote) => {
      const target = desired.find((line) => same(remote, line));
      return target && target.quantity !== remote.quantity ? [{ id: remote.id, quantity: target.quantity }] : [];
    });
    const additions = desired.filter((target) => !cart!.lines.nodes.some((remote) => same(remote, target)));
    if (removals.length) cart = await mutate("cartLinesRemove", `mutation Remove($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ${cartFields} } userErrors { message } warnings { message } }
    }`, { cartId: cart.id, lineIds: removals });
    if (updates.length) cart = await mutate("cartLinesUpdate", `mutation Update($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ${cartFields} } userErrors { message } warnings { message } }
    }`, { cartId: cart.id, lines: updates });
    if (additions.length) cart = await mutate("cartLinesAdd", `mutation Add($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${cartFields} } userErrors { message } warnings { message } }
    }`, { cartId: cart.id, lines: additions });
  }
  if (cart.lines.nodes.length !== desired.length || cart.totalQuantity !== lines.reduce((sum, line) => sum + line.quantity, 0) ||
    !desired.every((target) => cart!.lines.nodes.some((remote) => remote.merchandise.id === target.merchandiseId && (remote.sellingPlanAllocation?.sellingPlan.id || null) === (target.sellingPlanId || null) && remote.quantity === target.quantity))) {
    throw new ShopError("Shopify adjusted your cart. Check availability and try again.");
  }
  const checkout = new URL(cart.checkoutUrl);
  if (checkout.protocol !== "https:" || checkout.username || checkout.password) throw new ShopError("Shopify returned an invalid checkout URL.", 502);
  return {
    id: cart.id,
    summary: {
      totalQuantity: cart.totalQuantity, checkoutUrl: checkout.href, subtotal: cart.cost.subtotalAmount,
      lines: lines.map((selection, index) => {
        const target = desired[index];
        const remote = cart!.lines.nodes.find((r) => r.merchandise.id === target.merchandiseId && (r.sellingPlanAllocation?.sellingPlan.id || null) === (target.sellingPlanId || null))!;
        return { selection, unitPrice: remote.cost.amountPerQuantity };
      })
    }
  };
}

export function customerAccountUrl(): string {
  const value = process.env.SHOPIFY_CUSTOMER_ACCOUNT_URL;
  if (!value) throw new ShopError("Subscription management is not configured. Please contact the roastery.", 503);
  let url: URL;
  try { url = new URL(value); } catch { throw new ShopError("The customer account URL is invalid.", 503); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash ||
    !/^\/account\/?$/.test(url.pathname) || !url.hostname.includes(".") || /^(localhost|127\.|0\.|.*\.local$)/i.test(url.hostname) ||
    url.hostname === "admin.shopify.com" || url.hostname === "shopify.com") {
    throw new ShopError("Configure the public HTTPS Shopify storefront /account login URL, not an admin or private management link.", 503);
  }
  return url.href;
}
