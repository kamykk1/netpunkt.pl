import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export const SHOP_PRODUCTS_BUCKET = "shop-products";

/** Czy URL wygląda na już zhostowany u nas (storage / ta sama domena API). */
export function isHostedShopImageUrl(url: string, publicStorageBase?: string): boolean {
  if (!url?.startsWith("http")) return false;
  if (url.includes("/storage/v1/object/public/shop-products/")) return true;
  if (publicStorageBase && url.startsWith(publicStorageBase)) return true;
  return false;
}

export async function mirrorShopProductImages(
  service: SupabaseClient,
  urls: string[],
  importKey: string,
  max = 12,
): Promise<string[]> {
  const out: string[] = [];
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  const storageBase = supabaseUrl ? `${supabaseUrl}/storage/v1/object/public/${SHOP_PRODUCTS_BUCKET}/` : "";

  for (const remote of urls.slice(0, max)) {
    if (!remote?.startsWith("http")) continue;
    if (isHostedShopImageUrl(remote, storageBase)) {
      out.push(remote);
      continue;
    }
    try {
      const res = await fetch(remote, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120",
          "Referer": "https://www.aliexpress.com/",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(18_000),
      });
      if (!res.ok) {
        out.push(remote);
        continue;
      }
      const ct = res.headers.get("content-type") || "image/jpeg";
      if (!ct.includes("image")) {
        out.push(remote);
        continue;
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > 6_000_000) {
        out.push(remote);
        continue;
      }
      const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
      const path = `imports/${importKey}/${crypto.randomUUID()}.${ext}`;
      const { error } = await service.storage.from(SHOP_PRODUCTS_BUCKET).upload(path, buf, {
        contentType: ct,
        upsert: true,
      });
      if (error) {
        out.push(remote);
        continue;
      }
      const { data } = service.storage.from(SHOP_PRODUCTS_BUCKET).getPublicUrl(path);
      out.push(data.publicUrl);
    } catch {
      out.push(remote);
    }
  }
  return out.length ? out : urls.slice(0, max);
}