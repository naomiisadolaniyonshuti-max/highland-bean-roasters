# Highland Bean Roasters storefront

## Project and Shopify store

This is a custom Next.js 15 / React 19 headless storefront for **Highland Bean Roasters**, using `highland-bean-roasters-eqrrvte7.myshopify.com`. It is not a Shopify Liquid theme, Shopify CLI theme project, or Hydrogen app. Shopify's **Horizon** theme continues to render the hosted Online Store; its styling, sections, and settings are not pulled into this app. Do not run theme push/pull commands against this workspace.

The app uses the server-side Storefront GraphQL API for product variants, live prices, availability, carts, and Shopify-hosted checkout. It does not use the Admin API or write product options, prices, or inventory. Product names, photography, and editorial details are maintained in `lib/data/products.ts`; Shopify variant IDs are discovered by product handle. The hosted collections [All Coffees](https://highland-bean-roasters-eqrrvte7.myshopify.com/collections/all-coffees) and [Products](https://highland-bean-roasters-eqrrvte7.myshopify.com/collections/all) remain separate: this app queries the five configured handles, not collection membership.

`app/` contains the page and API routes, `components/` the custom UI, `lib/shopify/` the integration, `public/` images/video, and `tests/` mocked Shopify tests. The root `index.html` is an empty placeholder, not a runnable storefront. No Git metadata was present during inspection.

## Run locally

Use Node.js 20.9 or newer, with `node` and `npm` available in your terminal. Install dependencies with `npm ci` if they are absent, copy `.env.local.example` to `.env.local`, and configure a real Storefront token privately. The example contains the correct store domain but only a placeholder token; copying it alone does not enable ordering.

For a preview explicitly bound to port 3187:

```powershell
npm run dev -- --hostname 127.0.0.1 --port 3187
```

Open `http://127.0.0.1:3187`. Plain `npm run dev` uses Next.js's default port, normally 3000, not 3187. Check for a listener with `Get-NetTCPConnection -LocalPort 3187 -State Listen -ErrorAction SilentlyContinue`; if another application owns that port, use a free port such as 3188 instead of terminating an unknown process. If `node`/`npm` is not recognized, make an existing Node installation available in PATH and restart the terminal. Generated `.next` output and `node_modules` do not replace a Node runtime.

On this machine, `.vscode/tasks.json` also provides **Validate Highland Bean storefront** and **Preview Highland Bean on 3187**, using an existing application-bundled Node 24 runtime because Node/npm are not on PATH. The preview serves the last production build; stop it before validating/rebuilding, then restart it. These tasks contain a machine-specific runtime path that may change when the installed application updates; a normal Node installation and the npm commands above are the portable setup.

Production requires `npm run build` followed by `npm run start -- --hostname 127.0.0.1 --port 3187`. Local preview startup does not publish or sync anything to Shopify. Missing Shopify configuration still permits page rendering but ordering returns HTTP 503.

Checks: `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.

## Shopify catalog, cart, and checkout

1. Configure `SHOPIFY_STORE_DOMAIN` (the permanent `myshopify.com` domain), `SHOPIFY_STOREFRONT_API_VERSION`, and `SHOPIFY_STOREFRONT_ACCESS_TOKEN` in `.env.local` or the hosting provider's protected environment secrets. Use a Storefront access token with product and selling-plan read access (`unauthenticated_read_product_listings`, `unauthenticated_read_selling_plans`) and cart/checkout access. Do not use an Admin API token. The default API version is `2026-10`; review Shopify's supported versions before upgrading. The previous `NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN` variable is accepted for migration, but no token should ever have a `NEXT_PUBLIC_` prefix.
2. Publish the five coffees to the token's Storefront sales channel using these exact handles:
   - `kenya-aa-nyeri`
   - `kenya-kirinyaga-peaberry` (limited lot, one-time only)
   - `ethiopia-yirgacheffe`
   - `ethiopia-guji-natural`
   - `highland-house-blend`
3. **Ethiopia Guji Natural** uses exactly two variant options: **Bag size** (or **Size**) and **Grind size** (legacy **Grind** is also accepted). Match spaces and punctuation exactly: sizes `250g / 8.8oz`, `340g / 12oz`, `1kg / 2.2lb`; grinds `Medium`, `Fine`, `Coarse`. All nine combinations are supported. The other four coffees are provisionally configured as single default variants, per the supplied store status; they have no invented size/grind selectors. Their cart selections use `null` for size and grind and resolve Shopify's `Title: Default Title` variant. If Shopify shows different options, the API reports the mismatch explicitly; confirm them and update the local definitions rather than changing the store to fit the app. Saved carts containing the previous unsupported options are removed with a visible notice on reload. No manually copied variant IDs or client credentials are required.
4. Install Shopify Subscriptions. Attach one recurring selling plan per eligible variant for each **2, 3, and 4 WEEK** interval, billing and delivering at the same frequency, with **10% off every order**. Initial-only discounts, prepaid billing, different intervals, and non-percentage discounts are deliberately excluded. Keep only one matching plan per interval. The server verifies both plan policies and the allocated price; it sends the real selling plan ID with each subscription cart line. Unsupported or unpublished variants/plans are unavailable, never silently changed to one-time purchases.
5. `/api/catalog` supplies live Shopify prices, currency, availability, variant IDs and eligible plans. The editorial base prices are centralized in `lib/data/products.ts` and match the supplied product-level prices: Guji $20, Yirgacheffe $30, House Blend $30, Nyeri $20, Peaberry $26. They are not displayed as live or checkout prices. Set and verify each variant's actual price in Shopify, including larger Guji bags; the storefront uses the selected variant's Shopify price. Inventory counts are never hardcoded: Shopify controls availability and validates quantities during cart mutations. Each product supports up to 100 variants and each variant up to 100 plan allocations; exceeding these limits produces an explicit error instead of using a partial catalog.
6. Add, quantity, removal, and frequency changes POST validated selections to `/api/cart`. The server creates or reconciles a real Shopify cart using `cartCreate`, `cartLinesAdd`, `cartLinesUpdate`, and `cartLinesRemove`. Its secret cart ID stays in an HttpOnly, SameSite=Strict cookie (Secure in production). `/api/checkout` revalidates the same cart and returns its Shopify-hosted checkout URL. No browser-supplied prices or IDs are trusted.
7. Browser local storage remembers the last confirmed selection; its count can be restored before reconnecting. After reload, the subtotal is explicitly unconfirmed until the next successful edit or checkout. Shopify can expire or complete carts; those are recreated from the validated saved selection. Requests are serialized within the page; simultaneous edits in separate tabs use the last submitted selection. Shopify errors never report a successful edit; after a partially applied upstream request, retrying reconciles the desired selection.
8. Configure shipping, taxes, payment methods, and your subscription cancellation policy in Shopify. Deploy to a Node-capable Next.js host, not a static HTML host. Keep storefront and API routes on the same origin; cart POST requests enforce the browser Origin header.

Missing configuration fails explicitly with HTTP 503; Shopify/network failures return actionable errors. There is no mock checkout fallback.

If product prices show **Unavailable**, first check the error above the coffee cards. Create `.env.local` from `.env.local.example`, privately set a real Storefront access token, and restart the local server. Never commit the token or give it a `NEXT_PUBLIC_` prefix. For a deployed site, configure the same server-side variables in the hosting provider and restart or redeploy as required. Then check `/api/catalog` on that site: an error indicates a connection or configuration problem; a successful response missing a variant calls for checking its product publication, handle, and exact Shopify options. Subscription prices also require matching selling plans. The example prices do not make products purchasable when live data is unavailable.

## Real customer subscription management

Set `SHOPIFY_CUSTOMER_ACCOUNT_URL` to your verified Shopify online storefront's public HTTPS `/account` login URL, for example `https://your-store.myshopify.com/account`. Shopify redirects customers through its customer-account sign-in flow. Do not use an Admin URL, a customer-specific magic link, a private token, or an arbitrary redirect target. This URL is server-configured, never accepted from a request.

Enable customer accounts and add the Shopify Subscriptions management extension to customer accounts. `/api/subscriptions/portal` redirects to sign-in; customers then open **Subscriptions**. Shopify authenticates the customer, checks contract ownership, and persists pause/resume and skip changes. The storefront does not invent subscription records, dates, status, or successful mutations.

**Approved native-app limitation:** Shopify's documented customer controls do not include self-service coffee swaps or 2/3/4-week frequency changes. Those are clearly labeled **team-assisted** on this site, as agreed. The contact link submits no mutation and claims no completed change. Authorized staff must verify the requester and update the real contract in Shopify Subscriptions, then confirm completion. Verify the support email before launch. Full self-service swaps/frequency editing requires a compatible subscription app or a separately scoped authenticated custom integration.

References: [Shopify Subscriptions customer experience](https://help.shopify.com/en/manual/products/purchase-options/subscriptions/shopify-subscriptions/customer-experience) and [subscription management setup](https://help.shopify.com/en/manual/products/purchase-options/subscriptions/shopify-subscriptions/setup).

## Security and team-only access

- Keep the source repository **private**, accessible only to the maker and named Highland Bean Roasters team members. Require MFA, least-privilege roles, protected production branches, and reviewed changes. Remove departed staff promptly; enable secret scanning and push protection where available.
- Restrict the hosting/deployment project, environment secrets, domain/DNS, Shopify Admin, and deployment credentials to the same authorized people. Use individual accounts, MFA, limited service identities, audited production deploys, and protected previews. The public storefront and anonymous shopper cart remain public; staff/deployment access does not.
- `.gitignore` excludes `.env`, `.env.*` except the placeholder `.env.local.example`, dependencies, and build output. Never put secrets in `NEXT_PUBLIC_*`, client components, public assets, product metadata, screenshots, logs, or Git. Store production credentials only in protected hosting secrets.
- There are no custom admin, subscription-mutation, or webhook endpoints here. Shopify handles authenticated subscription mutations. Any future custom endpoint must authenticate, authorize ownership/roles, protect against CSRF, validate input, and keep Admin tokens server-only. Future webhooks must verify Shopify's HMAC over the raw body and handle replay/idempotency before changing state.
- Configure hosting-level request/body limits and rate limits for public catalog/cart routes. Never log the full cart ID, checkout URL, access token, or customer data. Use HTTPS in production.
- The source review found no confirmed exposed credentials, but this workspace has **no Git metadata**. Commit history, remote visibility, collaborator lists, hosting permissions, and historical secrets cannot be verified locally. Check these in the actual repository/provider before launch. If a secret ever entered Git, rotate/revoke it first, remove it from tracked files/history with the team, and review access logs; adding `.gitignore` alone does not remove tracked secrets.

## Launch verification

- Run the automated checks above; tests mock Shopify, not live transactions.
- With the real environment configured, verify every offered size/grind and live price, one-time vs subscription separation, all three selling-plan intervals, cart count/subtotal, quantity/removal, refresh, sold-out items, API failures, and retry behavior.
- Run Shopify-supported test-payment orders for one-time and subscription checkout without using real customer payment details. Confirm the checkout discount, frequency, shipping, taxes, and resulting subscription contract. Do not enable live payments until these pass.
- Using a team-owned test customer, verify customer-account authentication, contract isolation from another test account, and persisted pause/resume/skip after sign-out/sign-in. Verify team-assisted swap/frequency changes against the real contract. No production customer subscriptions should be changed during testing.
- Confirm roastery address, map pin, hours, phone, support email, and tour details. The current map is approximate.

## Images and hero media

Product photography is assigned in `lib/data/products.ts`. Cards retain each image's aspect ratio and use `object-fit: contain`; update `imageAspectRatio` when replacing a photo.

The hero uses local `public/videos/coffee-roasting.mp4` and `public/images/coffee-roasting-poster.jpg`, from [Coffee Beans in Roasting Machine by Olha Ruskykh on Pexels](https://www.pexels.com/video/coffee-beans-in-roasting-machine-6280333/) under the [Pexels License](https://www.pexels.com/license/). It is illustrative footage, not Highland Bean's roastery.

The video has autoplay, muted, loop, and playsinline enabled, with no play/pause button or native controls. The poster stays underneath until playback starts, and remains if media loading or browser autoplay fails, without a disruptive status overlay. Browser/OS policies can still prevent playback; the site never claims it can override them. As requested, reduced-motion no longer suppresses this video, while reduced-motion scrolling/button styles remain.
