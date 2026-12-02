export const offers = ["sale", "swap", "giveaway"] as const;
export const conditions = ["like_new", "good", "fair", "poor"] as const;
export const sorts = ["nearest", "recent", "personal", "trending"] as const;
export const offerLabels = { sale: "Sell", swap: "Swap", giveaway: "Free" };
export const sortLabels = { nearest: "Nearest First", recent: "Recently Added", personal: "For You", trending: "Trending" };
export const neighborhoods = [
  ["thamel", "Thamel, Kathmandu", 27.715, 85.312],
  ["lazimpat", "Lazimpat, Kathmandu", 27.723, 85.322],
  ["baluwatar", "Baluwatar, Kathmandu", 27.729, 85.334],
  ["baneshwor", "New Baneshwor, Kathmandu", 27.689, 85.343],
  ["boudha", "Boudha, Kathmandu", 27.722, 85.361],
  ["kalanki", "Kalanki, Kathmandu", 27.693, 85.282],
  ["patan", "Patan, Lalitpur", 27.673, 85.325],
  ["jhamsikhel", "Jhamsikhel, Lalitpur", 27.680, 85.310],
  ["bhaktapur", "Bhaktapur", 27.672, 85.428],
  ["kirtipur", "Kirtipur", 27.678, 85.277],
  ["pokhara", "Lakeside, Pokhara", 28.212, 83.958],
  ["bharatpur", "Bharatpur, Chitwan", 27.685, 84.433],
  ["butwal", "Butwal", 27.700, 83.466],
  ["dharan", "Dharan", 26.813, 87.280],
  ["biratnagar", "Biratnagar", 26.453, 87.272],
] as const;

export function nearestNeighborhood(lat: number, lng: number) {
  const cosine = Math.cos(lat * Math.PI / 180);
  const ranked = neighborhoods.map(n => ({ id: n[0], delta: (n[2] - lat) ** 2 + ((n[3] - lng) * cosine) ** 2 }));
  const closest = ranked.sort((a, b) => a.delta - b.delta)[0];
  return closest.delta <= 0.15 ** 2 ? closest.id : "";
}

export function label(value: string) {
  return value.replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
}

export function safePath(value: string | null, fallback = "/") {
  return value && /^\/(?![\\/])/.test(value) && !/[\\\u0000-\u001f\u007f]/.test(value) ? value : fallback;
}

export function publicImage(bucket: string, path?: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url && path ? `${url}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}` : null;
}

export function safeCover(cover?: string | null) {
  if (!cover) return null;
  try {
    const url = new URL(cover);
    const catalogHost = url.hostname === "covers.openlibrary.org" || url.hostname === "images.isbndb.com";
    return catalogHost && url.protocol === "https:" && !url.port && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export const priceLabel = (price: number) => "NPR " + new Intl.NumberFormat("en-NP").format(price);
