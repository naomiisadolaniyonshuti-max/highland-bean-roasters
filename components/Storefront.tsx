"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Hero from "@/components/Hero";
import { money, products, type Cadence, type Grind, type Product, type Size } from "@/lib/data/products";
import { formatMoney, selectionKey, type CartLine, type CartSummary, type CatalogVariant } from "@/lib/shopify/types";

type CartEntry = CartLine & { product: Product; price: string };
const nav = [
  ["Coffees", "#coffees"], ["Subscriptions", "#subscriptions"],
  ["Add a Coffee Guide", "#guide"], ["Directions & Map", "#visit"], ["Shopify & Costs", "#shopify"]
];
const grinds: Grind[] = ["Medium", "Fine", "Coarse"];
const sizes: Size[] = ["250g / 8.8oz", "340g / 12oz", "1kg / 2.2lb"];
const cadences: Cadence[] = [2, 3, 4];

function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy?: string }) {
  return <div className="section-heading"><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{copy && <p>{copy}</p>}</div>;
}

function Bag({ product, weight, grind }: { product: Product; weight: Size | null; grind: Grind | null }) {
  return <div className="bag" aria-label={`${product.name} bag label`}>
    <div className="bag-fold" /><div className="bag-label">
      <div className="bag-band" style={{ backgroundColor: product.labelColor }}>{product.origin}</div>
      <div className="bag-content"><span className="bag-brand">HIGHLAND BEAN <small>ROASTERS · PORTLAND, OR</small></span>
        <strong>{product.name}</strong><span>{product.region}</span>
        <em>{product.notes.join(" · ")}</em>
        <div className="roast-meter" aria-label={`Roast level ${product.roastLevel} of 5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= product.roastLevel ? "filled" : ""} />)}</div>
        <div className="bag-bottom"><span>{weight || "Bag size not specified"}</span><span>{grind || "Grind not specified"}</span></div>
      </div>
    </div>
  </div>;
}

function ProductCard({ product, filterGrind, filterSize, add, catalog, catalogLoading, busy }: { product: Product; filterGrind: Grind | ""; filterSize: Size | ""; add: (line: CartLine) => void; catalog: CatalogVariant[]; catalogLoading: boolean; busy: boolean }) {
  const [size, setSize] = useState<Size | null>(filterSize || product.sizes[0] || null);
  const [grind, setGrind] = useState<Grind | null>(filterGrind || product.grinds[0] || null);
  const [subscribed, setSubscribed] = useState(false);
  const [cadence, setCadence] = useState<Cadence>(2);
  const variant = catalog.find((v) => v.handle === product.handle && v.size === size && v.grind === grind);
  const availableCadences = cadences.filter((n) => variant?.plans[n]);
  const selectedCadence = availableCadences.includes(cadence) ? cadence : availableCadences[0];
  const subscriptionPrice = selectedCadence ? variant?.plans[selectedCadence]?.price : undefined;
  return <article className="product-card">
    <div className="product-art" style={{ aspectRatio: product.imageAspectRatio }}>{product.image ? <Image className="product-photo" src={product.image} alt={`${product.name} coffee bag`} fill sizes="(max-width: 700px) 100vw, (max-width: 1000px) 50vw, 33vw" /> : <Bag product={product} weight={size} grind={grind} />}<span className="product-tag">{product.badge || product.origin}</span></div>
    <div className="product-body">
      <span className="eyebrow">{product.origin}{product.badge ? ` · ${product.badge}` : ""}</span>
      <h3>{product.name}</h3><p className="product-region">{product.region} · {product.process}</p>
      <p className="notes">{product.notes.join(" · ")}</p><p className="product-roast">{product.roast}</p>
      {product.sizes.length > 0 && product.grinds.length > 0 && <div className="form-grid">
        <label>Bag size<select value={size || ""} onChange={(e) => setSize(e.target.value as Size)}>{product.sizes.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Grind size<select value={grind || ""} onChange={(e) => setGrind(e.target.value as Grind)}>{product.grinds.map((g) => <option key={g}>{g}</option>)}</select></label>
      </div>}
      <fieldset className="purchase-options"><legend>Purchase option</legend>
        <label><input type="radio" name={`${product.handle}-purchase`} checked={!subscribed} onChange={() => setSubscribed(false)} /> One-time <b>{variant ? formatMoney(variant.price) : catalogLoading ? "Loading…" : "Unavailable"}</b></label>
        {product.subscribable ? <label><input type="radio" name={`${product.handle}-purchase`} checked={subscribed} disabled={!subscriptionPrice} onChange={() => setSubscribed(true)} /> Subscribe & save 10% <b>{subscriptionPrice ? formatMoney(subscriptionPrice) : catalogLoading ? "Loading…" : "Unavailable"}</b></label> : <p>Limited lot — one-time only.</p>}
      </fieldset>
      {subscribed && <label className="cadence-label">Deliver every<select value={selectedCadence || ""} onChange={(e) => setCadence(Number(e.target.value) as Cadence)}>{availableCadences.map((n) => <option value={n} key={n}>{n} weeks</option>)}</select></label>}
      <button className="button button-dark full" disabled={busy || !variant?.available || (subscribed && !subscriptionPrice)} onClick={() => add({ handle: product.handle, size, grind, cadence: subscribed ? selectedCadence : null, quantity: 1 })}>{catalogLoading ? "Checking availability…" : variant?.available ? "Add to cart" : "Currently unavailable"} <span>↗</span></button>
    </div>
  </article>;
}

function Map() {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let disposed = false;
    let map: import("leaflet").Map | undefined;
    import("leaflet").then((L) => {
      if (disposed || !container.current) return;
      map = L.map(container.current, { scrollWheelZoom: false }).setView([45.5045, -122.6438], 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      L.circleMarker([45.5045, -122.6438], { radius: 9, color: "#fff", weight: 3, fillColor: "#8c5a2b", fillOpacity: 1 }).addTo(map).bindPopup("Highland Bean Roasters<br>2134 SE Division St");
    }).catch((error: unknown) => { console.error("Could not load the map:", error); setFailed(true); });
    return () => { disposed = true; map?.remove(); };
  }, []);
  return <div className="map-wrap"><div ref={container} className="map" aria-label="Map showing the approximate roastery location" />{failed && <p>Map unavailable. Use the directions links below.</p>}</div>;
}

function Portal() {
  return <div className="portal">
    <div className="portal-top"><div><span className="eyebrow">YOUR DAILY RITUAL</span><h3>Manage your subscription</h3></div><span className="status">Secure sign-in</span></div>
    <p className="muted">Sign in to your Shopify customer account, then open Subscriptions. Changes are saved to your real subscription by Shopify.</p>
    <div className="portal-grid"><div>
      <span className="field-title">CUSTOMER ACCOUNT</span><h4>Keep your mornings flexible.</h4>
      <p>View upcoming deliveries, pause or resume your subscription, and skip an upcoming order after signing in.</p>
      <div className="portal-actions"><a className="button button-dark" href="/api/subscriptions/portal">Manage subscriptions <span>↗</span></a></div>
    </div><div className="portal-aside"><span className="field-title">COFFEE & FREQUENCY CHANGES</span><p>Want to swap coffee or change to a 2-, 3-, or 4-week delivery? These changes are team-assisted.</p><p><a className="text-button" href="mailto:hello@highlandbean.coffee?subject=Subscription%20coffee%20or%20frequency%20change">Contact the Highland Bean team</a></p><p>A request is not a confirmed change. Our team will verify your account and confirm once it is saved in Shopify.</p></div></div>
  </div>;
}

function Guide() {
  const [name, setName] = useState("Ethiopia Sidama Honey");
  const [origin, setOrigin] = useState("Ethiopian");
  const [region, setRegion] = useState("Bensa, Sidama");
  const [notes, setNotes] = useState("Apricot, Honey, Black Tea");
  const [roast, setRoast] = useState("Light-Medium Filter");
  const [size, setSize] = useState("340g / 12oz");
  const [grind, setGrind] = useState("Medium");
  const [price, setPrice] = useState("25");
  const handle = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const numericPrice = Number(price);
  return <section id="guide" className="section guide-section"><div className="container">
    <SectionHeading eyebrow="STAFF GUIDE" title="How to add a coffee" copy="A little care from first details to the final cup." />
    <div className="steps four"><div><span>01</span><h3>Gather the details</h3><p>Confirm origin, process, roast, tasting notes, and available bag sizes.</p></div><div><span>02</span><h3>Create in Shopify</h3><p>Add the product, photos, price, and each size and grind variant.</p></div><div><span>03</span><h3>Set up subscriptions</h3><p>Attach the 10% selling plan for eligible coffees and delivery intervals.</p></div><div><span>04</span><h3>Connect & check</h3><p>Add the product handle and exact options to the storefront, publish it to the Storefront channel, then test checkout. Variant IDs are discovered automatically.</p></div></div>
    <div className="guide-preview"><div><span className="eyebrow">TRY IT YOURSELF</span><h3>Preview a new coffee</h3><p className="muted">Draft your details here before adding them to Shopify. This preview does not save products.</p><div className="form-grid guide-fields">
      <label>Coffee name<input value={name} onChange={(e) => setName(e.target.value)} /></label><label>Origin<input value={origin} onChange={(e) => setOrigin(e.target.value)} /></label>
      <label>Region<input value={region} onChange={(e) => setRegion(e.target.value)} /></label><label>Tasting notes<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <label>Roast<input value={roast} onChange={(e) => setRoast(e.target.value)} /></label><label>Bag size<input value={size} onChange={(e) => setSize(e.target.value)} /></label>
      <label>Grind size<input value={grind} onChange={(e) => setGrind(e.target.value)} /></label><label>Price ($)<input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
    </div></div><div className="draft-card"><span className="eyebrow">PRODUCT PREVIEW</span><h3>{name || "Your coffee"}</h3><p>{origin} · {region}</p><p className="notes">{notes}</p><p>{roast} · {size} · {grind}</p><p className="draft-price">{price !== "" && Number.isFinite(numericPrice) && numericPrice >= 0 ? `${money(numericPrice)} / ${money(Math.round(numericPrice * 90) / 100)} subscribed` : "Enter a valid price"}</p><hr /><p><b>Handle</b><br />{handle || "—"}</p><p><b>Tags</b><br />{origin}, {roast}</p><p><b>Selling plan</b><br />Subscribe & Save 10% · 2 / 3 / 4 wks</p></div></div>
  </div></section>;
}

export default function Storefront() {
  const [origin, setOrigin] = useState("All");
  const [grind, setGrind] = useState<Grind | "">("");
  const [size, setSize] = useState<Size | "">("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<CatalogVariant[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [summary, setSummary] = useState<CartSummary | null>(null);
  const [cartBusy, setCartBusy] = useState(false);
  const cartLock = useRef(false);

  useEffect(() => {
    let active = true;
    fetch("/api/catalog").then(async (response) => {
      const result: { variants?: CatalogVariant[]; error?: string } = await response.json();
      if (!response.ok || !result.variants) throw new Error(result.error || "Coffee availability could not be loaded.");
      if (active) { setCatalog(result.variants); setCatalogLoading(false); }
    }).catch((error: unknown) => { if (active) { setCatalogError(error instanceof Error ? error.message : "Coffee availability could not be loaded."); setCatalogLoading(false); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("highland-cart");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!Array.isArray(parsed)) throw new Error("Cart data is not a list");
        const valid = parsed.filter((line): line is CartLine => {
          if (!line || typeof line !== "object") return false;
          const p = products.find((item) => item.handle === line.handle);
          return !!p && p.variants.some((v) => v.size === line.size && v.grind === line.grind) && Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 99 && (line.cadence === null || (p.subscribable && cadences.includes(line.cadence)));
        });
        if (valid.length !== parsed.length) setError("Some saved cart items were invalid and have been removed.");
        setCart(valid);
      }
    } catch (e) { console.error("Could not load saved cart:", e); setError("Your saved cart could not be loaded."); }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem("highland-cart", JSON.stringify(cart)); }
    catch (e) { console.error("Could not save cart:", e); setError("Your cart could not be saved on this device."); }
  }, [cart, loaded]);
  useEffect(() => {
    if (!cartOpen && !menuOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    dialog?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setCartOpen(false); setMenuOpen(false); }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), select:not([disabled]), input:not([disabled])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [cartOpen, menuOpen]);
  const originProducts = products.filter((p) => origin === "All" || (origin === "Subscriptions" ? p.subscribable : p.origin === origin));
  const visible = originProducts.filter((p) => (!grind || p.grinds.includes(grind)) && (!size || p.sizes.includes(size)));
  const availableGrinds = grinds.filter((g) => originProducts.some((p) => p.grinds.includes(g) && (!size || p.sizes.includes(size))));
  const availableSizes = sizes.filter((s) => originProducts.some((p) => p.sizes.includes(s) && (!grind || p.grinds.includes(grind))));
  const entries = useMemo(() => cart.flatMap((line): CartEntry[] => {
    const product = products.find((p) => p.handle === line.handle);
    const variant = product?.variants.find((v) => v.size === line.size && v.grind === line.grind);
    const confirmed = summary?.lines.find((entry) => selectionKey(entry.selection) === selectionKey(line));
    const remote = catalog.find((v) => v.handle === line.handle && v.size === line.size && v.grind === line.grind);
    const price = confirmed?.unitPrice || (line.cadence ? remote?.plans[line.cadence]?.price : remote?.price);
    return product && variant ? [{ ...line, product, price: price ? formatMoney(price) : "Price not confirmed" }] : [];
  }), [cart, catalog, summary]);
  const count = summary?.totalQuantity ?? cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = summary ? formatMoney(summary.subtotal) : "Confirmed when updated";
  const saveCart = async (next: CartLine[]) => {
    if (cartLock.current) return;
    cartLock.current = true;
    setCartBusy(true); setError(""); setCartOpen(true);
    try {
      const response = await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: next }) });
      const result: CartSummary & { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error || "Your cart could not be updated.");
      setSummary(result);
      setCart(next);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Your cart could not be updated.");
    } finally { cartLock.current = false; setCartBusy(false); }
  };
  const add = (line: CartLine) => {
    setError("");
    const existing = cart.find((i) => i.handle === line.handle && i.size === line.size && i.grind === line.grind && i.cadence === line.cadence);
    if (existing && existing.quantity >= 99) {
      setError("A cart line can contain at most 99 bags.");
      setCartOpen(true);
      return;
    }
    const index = cart.findIndex((item) => selectionKey(item) === selectionKey(line));
    void saveCart(index < 0 ? [...cart, line] : cart.map((item, i) => i === index ? { ...item, quantity: item.quantity + 1 } : item));
  };
  const updateQuantity = (index: number, quantity: number) => void saveCart(cart.flatMap((item, i) => i !== index ? [item] : quantity > 0 ? [{ ...item, quantity: Math.min(99, quantity) }] : []));
  const updateCadence = (index: number, cadence: Cadence) => {
    const line = cart[index];
    const matchingIndex = cart.findIndex((item, i) => i !== index && item.handle === line.handle && item.size === line.size && item.grind === line.grind && item.cadence === cadence);
    if (matchingIndex >= 0 && cart[matchingIndex].quantity + line.quantity > 99) {
      setError("Changing this frequency would exceed 99 bags on one cart line. Reduce the quantities first.");
      return;
    }
    setError("");
    void saveCart(matchingIndex < 0
      ? cart.map((item, i) => i === index ? { ...item, cadence } : item)
      : cart.flatMap((item, i) => i === index ? [] : [i === matchingIndex ? { ...item, quantity: item.quantity + line.quantity } : item]));
  };
  const checkout = async () => {
    if (cartLock.current) return;
    cartLock.current = true;
    setCheckoutLoading(true); setError("");
    try {
      const response = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: cart }) });
      const result: { checkoutUrl?: string; error?: string } = await response.json();
      if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Unable to start checkout. Please try again.");
      window.location.assign(result.checkoutUrl);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to start checkout. Please try again."); setCheckoutLoading(false); cartLock.current = false; }
  };
  return <>
    <div className="announcement">FRESHLY ROASTED IN PORTLAND, OREGON <span aria-hidden="true">|</span> GOOD COFFEE, GOOD COMPANY</div>
    <header className="header"><div className="container header-inner">
      <a className="brand" href="#top"><span className="brand-logo" aria-hidden="true" /><span className="brand-name"><strong>HIGHLAND BEAN</strong><span>ROASTERS · PORTLAND, OR</span></span></a>
      <nav className="desktop-nav" aria-label="Main navigation"><a href="#coffees">The coffees</a><a href="#subscriptions">Subscriptions</a><a href="#visit">Visit us</a></nav>
      <div className="header-actions"><button className="cart-button" onClick={() => { setCartOpen(true); setMenuOpen(false); }}>Cart <span>{count}</span></button><button className="menu-button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><span /><span /></button></div>
    </div></header>
    <main id="top">
      <Hero />
      <div className="ticker"><span>GOOD COFFEE, GROWN WITH CARE</span><span aria-hidden="true">|</span><span>ROASTED SLOWLY IN PORTLAND</span><span aria-hidden="true">|</span><span>FROM THE HIGHLANDS TO YOUR HOME</span></div>
      <section id="coffees" className="section coffees-section"><div className="container"><div className="section-heading-row"><SectionHeading eyebrow="THE COFFEES" title="Find your new favorite." copy="Distinctive coffees, sourced with intention and roasted to let their stories shine." /><p className="section-index">01 / THE COLLECTION</p></div>
        <div className="filters"><div className="origin-filters" aria-label="Filter by origin">{["All", "Kenyan", "Ethiopian", "Subscriptions"].map((item) => <button key={item} className={origin === item ? "active" : ""} aria-pressed={origin === item} onClick={() => { setOrigin(item); setGrind(""); setSize(""); }}>{item}</button>)}</div><div className="filter-selects"><label>Grind size<select value={grind} onChange={(e) => setGrind(e.target.value as Grind | "")}><option value="">Any</option>{availableGrinds.map((g) => <option key={g}>{g}</option>)}</select></label><label>Bag size<select value={size} onChange={(e) => setSize(e.target.value as Size | "")}><option value="">Any size</option>{availableSizes.map((s) => <option key={s} value={s}>{s}</option>)}</select></label></div></div>
        {catalogError && <p className="error" role="alert">Live prices and availability could not be loaded. {catalogError}</p>}
        {visible.length ? <div className="product-grid">{visible.map((p) => <ProductCard key={`${p.handle}-${grind}-${size}`} product={p} filterGrind={grind} filterSize={size} add={add} catalog={catalog} catalogLoading={catalogLoading} busy={!loaded || cartBusy || checkoutLoading} />)}</div> : <div className="empty-results">No coffees match those filters. Try another size or grind.</div>}
      </div></section>
      <section id="subscriptions" className="section subscribe-section"><div className="container"><div className="section-heading-row"><SectionHeading eyebrow="SUBSCRIBE & SAVE" title="A better morning, on repeat." copy="Your favorite coffee, right on time. Save 10% on every subscription bag." /><a className="button button-outline" href="#coffees">Find your coffee ↗</a></div><div className="steps"><div><span>01</span><h3>Pick your coffee</h3><p>Choose the roast, bag size, and grind that feels like you.</p></div><div><span>02</span><h3>Set your rhythm</h3><p>Fresh coffee delivered every 2, 3, or 4 weeks.</p></div><div><span>03</span><h3>Make it yours</h3><p>Swap, pause, or skip when your routine changes.</p></div></div><Portal /></div></section>
      <Guide />
      <section id="visit" className="section visit-section"><div className="container"><div className="section-heading-row"><SectionHeading eyebrow="DIRECTIONS & MAP" title="Come say hello." copy="Find us in the heart of Southeast Portland. There’s always something good brewing." /><p className="section-index">05 / THE ROASTERY</p></div><div className="visit-grid"><Map /><div className="visit-info"><span className="eyebrow">THE ROASTERY</span><h3>Highland Bean Roasters</h3><p>2134 SE Division St<br />Portland, OR 97202</p><p><a href="tel:+15035550148">(503) 555-0148</a><br /><a href="mailto:hello@highlandbean.coffee">hello@highlandbean.coffee</a></p><h4>Hours</h4><p>Mon–Fri &nbsp; 7:00 am – 4:00 pm<br />Sat &nbsp; 8:00 am – 5:00 pm<br />Sun &nbsp; 8:00 am – 3:00 pm</p><p>We roast Tuesday & Friday — tours on the first Saturday of each month.</p><p>Street parking nearby. Transit and bike-friendly routes serve SE Division Street.</p><div className="map-links"><a href="https://www.google.com/maps/search/?api=1&query=2134+SE+Division+St%2C+Portland%2C+OR+97202" target="_blank" rel="noreferrer">Google Maps ↗</a><a href="https://maps.apple.com/?q=2134+SE+Division+St%2C+Portland%2C+OR+97202" target="_blank" rel="noreferrer">Apple Maps ↗</a></div></div></div></div></section>
      <section id="shopify" className="shopify-section"><div className="container shopify-inner"><div><span className="eyebrow">SHOPIFY & COSTS</span><h2>Thoughtful coffee, simply delivered.</h2><p>Checkout is securely hosted by Shopify. Shipping and any applicable taxes are calculated at checkout.</p></div><a href="#coffees" className="button button-outline">Explore the coffees ↗</a></div></section>
    </main>
    <footer><div className="container"><div className="footer-grid"><div><a className="brand footer-brand" href="#top"><span className="brand-logo" aria-hidden="true" /><span className="brand-name"><strong>HIGHLAND BEAN</strong><span>ROASTERS · PORTLAND, OR</span></span></a><p>High-grown coffee.<br />Good days ahead.</p></div><div><span className="field-title">EXPLORE</span>{nav.map(([label, href]) => <a key={href} href={href}>{label}</a>)}</div><div><span className="field-title">FIND US</span><p>2134 SE Division St<br />Portland, OR 97202</p><a href="tel:+15035550148">(503) 555-0148</a><a href="mailto:hello@highlandbean.coffee">hello@highlandbean.coffee</a></div><div><span className="field-title">A NOTE FROM US</span><p>Thoughtful coffee for wherever your day takes you.</p></div></div><div className="footer-bottom"><span>© 2026 Highland Bean Roasters</span><span>MADE WITH CARE IN PORTLAND, OR</span></div></div></footer>
    {menuOpen && <div className="overlay" onClick={() => setMenuOpen(false)}><aside className="drawer menu-drawer" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}><div className="drawer-head"><span className="eyebrow">EXPLORE HIGHLAND BEAN</span><button aria-label="Close menu" onClick={() => setMenuOpen(false)}>×</button></div><nav>{nav.map(([label, href], i) => <a key={href} href={href} onClick={() => setMenuOpen(false)}><small>0{i + 1}</small>{label}<span>↗</span></a>)}</nav><p>2134 SE Division St<br />Portland, OR 97202</p></aside></div>}
    {cartOpen && <div className="overlay" onClick={() => setCartOpen(false)}>
      <aside className="drawer cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping cart" aria-busy={cartBusy} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Your cart <small>({count})</small></h2></div><button aria-label="Close cart" onClick={() => setCartOpen(false)}>×</button></div>
        <div className="cart-content">{entries.length === 0 ? <div className="cart-empty"><p>Your cart is waiting for something good.</p><button className="button button-outline" onClick={() => setCartOpen(false)}>Explore coffees</button></div> : entries.map((line, index) => {
          const variant = catalog.find((v) => v.handle === line.handle && v.size === line.size && v.grind === line.grind);
          return <div className="cart-line" key={selectionKey(line)}>
            <div className="cart-art"><Bag product={line.product} weight={line.size} grind={line.grind} /></div>
            <div><h3>{line.product.name}</h3><p>{line.size && line.grind ? `${line.size} · ${line.grind}` : "Standard product"}</p>
              {line.cadence ? <label>Subscribe & save · deliver every<select value={line.cadence} disabled={cartBusy || checkoutLoading} onChange={(e) => updateCadence(index, Number(e.target.value) as Cadence)}>{cadences.map((n) => <option key={n} value={n} disabled={!variant?.plans[n]}>{n} weeks</option>)}</select></label> : <p>One-time purchase</p>}
              <strong>{line.price}</strong>
              <div className="quantity">
                <button aria-label={`Decrease ${line.product.name} quantity`} disabled={cartBusy || checkoutLoading} onClick={() => updateQuantity(index, line.quantity - 1)}>−</button><span>{line.quantity}</span>
                <button aria-label={`Increase ${line.product.name} quantity`} disabled={cartBusy || checkoutLoading || line.quantity >= 99} onClick={() => updateQuantity(index, line.quantity + 1)}>+</button>
                <button className="remove" disabled={cartBusy || checkoutLoading} onClick={() => updateQuantity(index, 0)}>Remove</button>
              </div>
            </div>
          </div>;
        })}</div>
        <div className="cart-footer">
          {error && <p className="error" role="alert">{error}</p>}
          {cartBusy && <p role="status">Updating your Shopify cart…</p>}
          <div className="subtotal"><span>Subtotal</span><strong>{subtotal}</strong></div>
          <p>Shipping and taxes calculated at checkout. Final prices are confirmed by Shopify.</p>
          <button className="button button-dark full" disabled={!entries.length || cartBusy || checkoutLoading} onClick={checkout}>{checkoutLoading ? <><span className="spinner" /> Starting checkout…</> : <>Checkout <span>↗</span></>}</button>
        </div>
      </aside>
    </div>}
  </>;
}
