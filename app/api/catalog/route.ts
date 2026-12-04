import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/shopify/storefront";
import { shopErrorResponse } from "@/lib/shopify/http";

export async function GET() {
  try {
    return NextResponse.json({ variants: await getCatalog() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return shopErrorResponse(error); }
}
