import { NextResponse } from "next/server";
import { ShopError, syncCart } from "./storefront";

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  let url: URL;
  try { url = new URL(origin || ""); } catch { throw new ShopError("This cart request is not allowed.", 403); }
  // Next can normalize request.url to localhost behind its production server/proxy.
  if (!["http:", "https:"].includes(url.protocol) || url.host !== request.headers.get("host") || url.username || url.password) {
    throw new ShopError("This cart request is not allowed.", 403);
  }
}

export async function cartResponse(request: Request, checkout = false) {
  try {
    assertSameOrigin(request);
    if (Number(request.headers.get("content-length")) > 32768) throw new ShopError("Cart request is too large.", 413);
    const text = await request.text();
    if (text.length > 32768) throw new ShopError("Cart request is too large.", 413);
    let body: unknown;
    try { body = JSON.parse(text); } catch { throw new ShopError("Cart request must contain valid JSON."); }
    if (!body || typeof body !== "object" || !("lines" in body)) throw new ShopError("Cart items are required.");
    if (checkout && (!Array.isArray(body.lines) || !body.lines.length)) throw new ShopError("Your cart is empty.");
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const { id, summary } = await syncCart(body.lines, cookieStore.get("highland-shopify-cart")?.value);
    const response = NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set("highland-shopify-cart", id, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 10
    });
    return response;
  } catch (error) {
    return shopErrorResponse(error);
  }
}

export function shopErrorResponse(error: unknown) {
  console.error("Shopify request failed:", error instanceof ShopError ? error.message : "Unexpected upstream or network error");
  return NextResponse.json({
    error: error instanceof ShopError ? error.message : "Shopify is unavailable. Please try again or contact the roastery."
  }, { status: error instanceof ShopError ? error.status : 502, headers: { "Cache-Control": "no-store" } });
}
