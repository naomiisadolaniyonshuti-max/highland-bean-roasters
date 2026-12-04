import { cartResponse } from "@/lib/shopify/http";

export async function POST(request: Request) {
  return cartResponse(request, true);
}
