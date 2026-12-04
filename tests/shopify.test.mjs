import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Use the project's TypeScript compiler without adding a test runtime dependency.
const require = createRequire(import.meta.url);
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  module._compile(compiled.outputText, filename);
};
const { getCatalog, syncCart, validateLines, customerAccountUrl } = require("../lib/shopify/storefront.ts");
const { products } = require("../lib/data/products.ts");
const { assertSameOrigin, cartResponse } = require("../lib/shopify/http.ts");
const originalFetch = globalThis.fetch;
const envKeys = ["SHOPIFY_STORE_DOMAIN", "SHOPIFY_STOREFRONT_ACCESS_TOKEN", "SHOPIFY_STOREFRONT_API_VERSION", "SHOPIFY_CUSTOMER_ACCOUNT_URL"];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const usd = (amount) => ({ amount: Number(amount).toFixed(2), currencyCode: "USD" });
let catalog;
let cart;
let calls;
let failure;

function allocation(cadence, price = 18, discount = 10) {
  return {
    priceAdjustments: [{ price: usd(price) }],
    sellingPlan: {
      id: `gid://shopify/SellingPlan/${cadence}`,
      recurringDeliveries: true,
      deliveryPolicy: { interval: "WEEK", intervalCount: cadence },
      billingPolicy: { interval: "WEEK", intervalCount: cadence },
      priceAdjustments: [{ adjustmentValue: { adjustmentPercentage: discount } }]
    }
  };
}
function line(overrides = {}) {
  return { handle: products[0].handle, ...products[0].variants[0], cadence: null, quantity: 1, ...overrides };
}
function remoteLine(input, index) {
  return {
    id: `gid://shopify/CartLine/${index}`,
    quantity: input.quantity, merchandise: { id: input.merchandiseId },
    sellingPlanAllocation: input.sellingPlanId ? { sellingPlan: { id: input.sellingPlanId } } : null,
    cost: { amountPerQuantity: usd(input.sellingPlanId ? 18 : 20) }
  };
}
function refreshCart() {
  cart.totalQuantity = cart.lines.nodes.reduce((sum, line) => sum + line.quantity, 0);
  cart.cost.subtotalAmount = usd(cart.lines.nodes.reduce((sum, line) => sum + line.quantity * Number(line.cost.amountPerQuantity.amount), 0));
}
beforeEach(() => {
  process.env.SHOPIFY_STORE_DOMAIN = "highland-test.myshopify.com";
  process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "test-storefront-token";
  process.env.SHOPIFY_STOREFRONT_API_VERSION = "2026-10";
  process.env.SHOPIFY_CUSTOMER_ACCOUNT_URL = "https://highland-test.myshopify.com/account";
  catalog = Object.fromEntries(products.map((p, index) => [`p${index}`, { variants: {
    pageInfo: { hasNextPage: false },
    nodes: p.variants.map((v, variantIndex) => ({
      id: `gid://shopify/ProductVariant/${index * 100 + variantIndex + 1}`,
      availableForSale: true, price: usd(20),
      selectedOptions: v.size === null && v.grind === null
        ? [{ name: "Title", value: "Default Title" }]
        : [{ name: "Bag size", value: v.size }, { name: "Grind size", value: v.grind }],
      sellingPlanAllocations: { pageInfo: { hasNextPage: false }, nodes: [2, 3, 4].map((n) => allocation(n)) }
    }))
  } }]));
  cart = null; calls = []; failure = null;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://highland-test.myshopify.com/api/2026-10/graphql.json");
    const body = JSON.parse(options.body);
    calls.push(body);
    const { query, variables } = body;
    if (failure) return Response.json(failure);
    if (query.includes("query Catalog")) return Response.json({ data: catalog });
    if (query.includes("query Cart(")) return Response.json({ data: { cart } });
    let name;
    if (query.includes("cartCreate(")) {
      name = "cartCreate";
      cart = {
        id: "gid://shopify/Cart/test?key=private-test-key",
        checkoutUrl: "https://highland-test.myshopify.com/checkouts/test",
        cost: { subtotalAmount: usd(0) }, totalQuantity: 0,
        lines: { pageInfo: { hasNextPage: false }, nodes: variables.input.lines.map(remoteLine) }
      };
    } else if (query.includes("cartLinesRemove(")) {
      name = "cartLinesRemove";
      cart.lines.nodes = cart.lines.nodes.filter((line) => !variables.lineIds.includes(line.id));
    } else if (query.includes("cartLinesUpdate(")) {
      name = "cartLinesUpdate";
      for (const change of variables.lines) cart.lines.nodes.find((line) => line.id === change.id).quantity = change.quantity;
    } else if (query.includes("cartLinesAdd(")) {
      name = "cartLinesAdd";
      cart.lines.nodes.push(...variables.lines.map((line, index) => remoteLine(line, calls.length * 100 + index)));
    } else { throw new Error("Unexpected GraphQL operation"); }
    refreshCart();
    return Response.json({ data: { [name]: { cart, userErrors: [], warnings: [] } } });
  };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of envKeys) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

test("resolves all five coffees and every size/grind with real prices and 2/3/4-week plans", async () => {
  const variants = await getCatalog();
  assert.equal(variants.length, products.reduce((sum, p) => sum + p.variants.length, 0));
  assert.deepEqual([...new Set(variants.map((v) => v.handle))], products.map((p) => p.handle));
  assert.equal(variants[0].price.amount, "20.00");
  assert.deepEqual(Object.keys(variants[0].plans), ["2", "3", "4"]);
  assert.equal(variants[0].plans[3].price.amount, "18.00");
  assert.deepEqual(variants.find((v) => v.handle === products[1].handle).plans, {});
});

test("matches all nine Guji selections with exact Shopify options and live availability", async () => {
  const sizes = ["250g / 8.8oz", "340g / 12oz", "1kg / 2.2lb"];
  const grinds = ["Medium", "Fine", "Coarse"];
  const variants = await getCatalog();
  const guji = variants.filter((v) => v.handle === "ethiopia-guji-natural");
  assert.equal(guji.length, 9);
  assert.deepEqual(guji.map(({ size, grind }) => ({ size, grind })),
    sizes.flatMap((size) => grinds.map((grind) => ({ size, grind }))));
  const selection = line({ handle: "ethiopia-guji-natural", size: sizes[2], grind: "Coarse" });
  const result = await syncCart([selection]);
  assert.deepEqual(result.summary.lines[0].selection, selection);
  assert.equal(calls.find((call) => call.query.includes("cartCreate(")).variables.input.lines[0].merchandiseId,
    catalog.p3.variants.nodes[8].id);
  catalog.p3.variants.nodes[8].availableForSale = false;
  await assert.rejects(syncCart([selection]), /unavailable/);
  catalog.p3.variants.nodes[0].selectedOptions[1].name = "Grind";
  assert.ok((await getCatalog()).some((v) => v.handle === selection.handle && v.grind === "Medium"));
});

test("default products resolve without invented options and reject unexpected Shopify variants", async () => {
  const defaults = (await getCatalog()).filter((v) => v.handle !== "ethiopia-guji-natural");
  assert.equal(defaults.length, 4);
  assert.ok(defaults.every((v) => v.size === null && v.grind === null));
  assert.throws(() => validateLines([line({ size: "340g / 12oz", grind: "Medium" })]), /invalid/);
  assert.throws(() => validateLines([line({ handle: "ethiopia-guji-natural", size: "250g / 8.8oz", grind: "Whole Bean" })]), /invalid/);
  catalog.p0.variants.nodes[0].selectedOptions = [{ name: "Grind size", value: "Medium" }];
  await assert.rejects(getCatalog(), /no longer has only a default variant/);
  catalog.p0.variants.nodes[0].selectedOptions = [{ name: "Title", value: "Default Title" }];
  catalog.p0.variants.nodes.push({ ...catalog.p0.variants.nodes[0], id: "gid://shopify/ProductVariant/999" });
  await assert.rejects(getCatalog(), /no longer has only a default variant/);
});

test("excludes wrong discounts, mismatched billing intervals, and misleading allocated prices", async () => {
  const allocations = catalog.p0.variants.nodes[0].sellingPlanAllocations.nodes;
  allocations[0].sellingPlan.priceAdjustments[0].adjustmentValue.adjustmentPercentage = 5;
  allocations[1].sellingPlan.billingPolicy.intervalCount = 6;
  allocations[2].priceAdjustments[0].price = usd(19);
  assert.deepEqual((await getCatalog())[0].plans, {});
});

test("rejects ambiguous plans and partial catalog pagination instead of guessing", async () => {
  catalog.p0.variants.nodes[0].sellingPlanAllocations.nodes.push(allocation(2));
  await assert.rejects(getCatalog(), /Multiple 10% plans/);
  catalog.p0.variants.pageInfo.hasNextPage = true;
  await assert.rejects(getCatalog(), /variant limit/);
});

test("rejects invalid quantities, unsupported options, duplicates, and limited-lot subscriptions", () => {
  for (const quantity of [0, -1, 100, 1.5, "2"]) assert.throws(() => validateLines([line({ quantity })]), /invalid/);
  assert.throws(() => validateLines([line({ grind: "Injected variant" })]), /invalid/);
  assert.throws(() => validateLines([line(), line()]), /Duplicate/);
  assert.throws(() => validateLines([line({ handle: products[1].handle, cadence: 2 })]), /invalid/);
  assert.throws(() => validateLines([line({ cadence: 5 })]), /invalid/);
  assert.throws(() => validateLines(null), /invalid/);
});

test("creates separate one-time/subscription lines, persists cart ID, updates, changes cadence and empties", async () => {
  const first = await syncCart([line(), line({ cadence: 2 })]);
  assert.equal(first.summary.totalQuantity, 2);
  assert.equal(first.summary.subtotal.amount, "38.00");
  const input = calls.find((call) => call.query.includes("cartCreate(")).variables.input;
  assert.equal(input.lines[0].merchandiseId, catalog.p0.variants.nodes[0].id);
  assert.equal(input.lines[0].sellingPlanId, undefined);
  assert.equal(input.lines[1].sellingPlanId, "gid://shopify/SellingPlan/2");
  const second = await syncCart([line({ quantity: 3 }), line({ cadence: 4 })], first.id);
  assert.equal(second.id, first.id);
  assert.equal(second.summary.totalQuantity, 4);
  assert.equal(second.summary.subtotal.amount, "78.00");
  assert.equal(calls.filter((call) => call.query.includes("cartCreate(")).length, 1);
  const reused = await syncCart([line({ quantity: 3 }), line({ cadence: 4 })], first.id);
  assert.equal(reused.summary.checkoutUrl, first.summary.checkoutUrl);
  const emptied = await syncCart([], first.id);
  assert.equal(emptied.summary.totalQuantity, 0);
  assert.equal(emptied.summary.subtotal.amount, "0.00");
});

test("never trusts browser-supplied prices or IDs and fails closed for unavailable plans/variants", async () => {
  const result = await syncCart([line({ price: 0, merchandiseId: "attacker-value" })]);
  assert.equal(result.summary.subtotal.amount, "20.00");
  const input = calls.find((call) => call.query.includes("cartCreate(")).variables.input;
  assert.notEqual(input.lines[0].merchandiseId, "attacker-value");
  catalog.p0.variants.nodes[0].availableForSale = false;
  await assert.rejects(syncCart([line()]), /unavailable/);
  catalog.p0.variants.nodes[0].availableForSale = true;
  catalog.p0.variants.nodes[0].sellingPlanAllocations.nodes = [];
  await assert.rejects(syncCart([line({ cadence: 3 })]), /10% subscription.*unavailable/);
});

test("rebuilds expired carts and surfaces Shopify errors and unavailable configuration", async () => {
  const result = await syncCart([line()], "expired-cart");
  assert.equal(result.summary.totalQuantity, 1);
  failure = { errors: [{ message: "Upstream failure" }] };
  await assert.rejects(syncCart([line()]), /could not process/);
  failure = null;
  delete process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
  await assert.rejects(syncCart([line()]), /not configured/);
});

test("portal accepts public HTTPS account login only, never request-selected or secret URLs", () => {
  assert.equal(customerAccountUrl(), "https://highland-test.myshopify.com/account");
  for (const url of ["http://store.example/account", "https://admin.shopify.com/account", "https://token@store.example/account", "https://store.example/account?token=secret", "https://store.example/private-magic-link", "not-a-url"]) {
    process.env.SHOPIFY_CUSTOMER_ACCOUNT_URL = url;
    assert.throws(customerAccountUrl);
  }
});

test("cart origin checks use the incoming host even when Next normalizes its internal URL", () => {
  const request = (origin) => new Request("http://localhost:3077/api/cart", { headers: { host: "127.0.0.1:3077", ...(origin ? { origin } : {}) } });
  assert.doesNotThrow(() => assertSameOrigin(request("http://127.0.0.1:3077")));
  for (const origin of [null, "null", "https://untrusted.example", "http://127.0.0.1:4000"]) {
    assert.throws(() => assertSameOrigin(request(origin)), /not allowed/);
  }
});

test("cart route keeps the secret ID in an HttpOnly cookie and reuses it at checkout", async () => {
  const headersPath = require.resolve("next/headers");
  require(headersPath);
  const savedHeaders = require.cache[headersPath].exports;
  let savedId;
  require.cache[headersPath].exports = { cookies: async () => ({ get: () => savedId ? { value: savedId } : undefined }) };
  try {
    const request = () => new Request("http://localhost:3077/api/cart", {
      method: "POST",
      headers: { host: "127.0.0.1:3077", origin: "http://127.0.0.1:3077", "Content-Type": "application/json" },
      body: JSON.stringify({ lines: [line({ cadence: 3 })] })
    });
    const response = await cartResponse(request());
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=strict/i);
    assert.equal(response.headers.get("cache-control"), "no-store");
    savedId = decodeURIComponent(cookie.split(";")[0].split("=").slice(1).join("="));
    const summary = await response.json();
    assert.equal(summary.totalQuantity, 1);
    assert.equal(JSON.stringify(summary).includes("private-test-key"), false);
    const checkout = await cartResponse(request(), true);
    assert.equal(checkout.status, 200);
    assert.equal((await checkout.json()).checkoutUrl, summary.checkoutUrl);
    assert.equal(calls.filter((call) => call.query.includes("cartCreate(")).length, 1);
  } finally { require.cache[headersPath].exports = savedHeaders; }
});

test("Shopify mutation rejections and quantity adjustments cannot look like success", async () => {
  const fixtureFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const query = JSON.parse(options.body).query;
    if (query.includes("cartCreate(")) return Response.json({ data: { cartCreate: { cart: null, userErrors: [{ message: "Out of stock" }] } } });
    return fixtureFetch(url, options);
  };
  await assert.rejects(syncCart([line()]), /Out of stock/);
  globalThis.fetch = async (url, options) => {
    const response = await fixtureFetch(url, options);
    const result = await response.json();
    if (result.data.cartCreate) {
      result.data.cartCreate.cart.totalQuantity = 1;
      result.data.cartCreate.cart.lines.nodes[0].quantity = 1;
    }
    return Response.json(result);
  };
  await assert.rejects(syncCart([line({ quantity: 2 })]), /adjusted your cart/);
});
