export type Cadence = 2 | 3 | 4;
export type Grind = "Medium" | "Fine" | "Coarse";
export type Size = "250g / 8.8oz" | "340g / 12oz" | "1kg / 2.2lb";
export type Variant = {
  size: Size | null;
  grind: Grind | null;
};
export type Product = {
  handle: string;
  name: string;
  origin: "Kenyan" | "Ethiopian" | "Kenya + Ethiopia";
  badge?: string;
  image?: string;
  imageAspectRatio?: string;
  region: string;
  process: string;
  roast: string;
  notes: [string, string, string];
  price: number;
  subscribable: boolean;
  labelColor: string;
  roastLevel: number;
  sizes: Size[];
  grinds: Grind[];
  variants: Variant[];
};

const medium: Grind = "Medium";
const fine: Grind = "Fine";
const coarse: Grind = "Coarse";
const small: Size = "250g / 8.8oz";
const regular: Size = "340g / 12oz";
const large: Size = "1kg / 2.2lb";

function product(input: Omit<Product, "variants">): Product {
  return {
    ...input,
    variants: !input.sizes.length && !input.grinds.length ? [{ size: null, grind: null }] : input.sizes.flatMap((size) => input.grinds.map((grind) => ({
      size,
      grind
    })))
  };
}

export const products: Product[] = [
  product({ handle: "kenya-aa-nyeri", name: "Kenya AA Nyeri", origin: "Kenyan", badge: "Bestseller", image: "/images/kenya-aa-nyeri-matte.webp", imageAspectRatio: "768 / 953", region: "Nyeri County, Central Kenya", process: "Washed", roast: "Light-Medium Filter", notes: ["Blackcurrant", "Hibiscus", "Citrus"], price: 20, subscribable: true, labelColor: "#a95436", roastLevel: 2, sizes: [], grinds: [] }),
  product({ handle: "kenya-kirinyaga-peaberry", name: "Kenya Kirinyaga Peaberry", origin: "Kenyan", badge: "Limited Lot", image: "/images/kenya-kirinyaga-peaberry.webp", imageAspectRatio: "768 / 1152", region: "Kirinyaga County, Kenya", process: "Double Washed", roast: "Light Filter", notes: ["Red Grapefruit", "Plum", "Cane Sugar"], price: 26, subscribable: false, labelColor: "#a95436", roastLevel: 1, sizes: [], grinds: [] }),
  product({ handle: "ethiopia-yirgacheffe", name: "Ethiopia Yirgacheffe", origin: "Ethiopian", badge: "Staff Pick", image: "/images/ethiopia-yirgacheffe.jpeg", imageAspectRatio: "736 / 1104", region: "Gedeo Zone, Yirgacheffe", process: "Washed", roast: "Light Filter", notes: ["Bergamot", "Jasmine", "Peach"], price: 30, subscribable: true, labelColor: "#c9924c", roastLevel: 1, sizes: [], grinds: [] }),
  product({ handle: "ethiopia-guji-natural", name: "Ethiopia Guji Natural", origin: "Ethiopian", image: "/images/ethiopia-guji-natural.webp", imageAspectRatio: "768 / 1023", region: "Hambela, Guji Zone", process: "Natural", roast: "Medium Omni-Roast", notes: ["Strawberry", "Dark Chocolate", "Red Wine"], price: 20, subscribable: true, labelColor: "#c9924c", roastLevel: 3, sizes: [small, regular, large], grinds: [medium, fine, coarse] }),
  product({ handle: "highland-house-blend", name: "Highland House Blend", origin: "Kenya + Ethiopia", badge: "Seasonal", image: "/images/highland-house-blend.webp", imageAspectRatio: "768 / 1029", region: "Kenya + Ethiopia", process: "Washed & Natural", roast: "Medium Omni-Roast", notes: ["Milk Chocolate", "Stone Fruit", "Brown Sugar"], price: 30, subscribable: true, labelColor: "#77694f", roastLevel: 3, sizes: [], grinds: [] })
];

export function money(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function priceFor(product: Product, subscribed: boolean): number {
  return Math.round(product.price * (subscribed ? 90 : 100)) / 100;
}
