import { NextResponse } from "next/server";
import { customerAccountUrl } from "@/lib/shopify/storefront";
import { shopErrorResponse } from "@/lib/shopify/http";

export async function GET() {
  try {
    // Shopify authenticates the customer and authorizes subscription ownership.
    return NextResponse.redirect(customerAccountUrl(), { status: 303, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return shopErrorResponse(error); }
}
