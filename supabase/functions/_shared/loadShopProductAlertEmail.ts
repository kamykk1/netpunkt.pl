import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  resolveShopProductAlertEmailContent,
  type ShopProductAlertEmailInput,
} from "./shopProductAlertEmailPlaceholders.ts";

export async function loadShopProductAlertEmail(
  service: SupabaseClient,
  input: ShopProductAlertEmailInput,
): Promise<{ subject: string; body: string; fromTemplate: boolean }> {
  const { data: template } = await service
    .from("email_templates")
    .select("subject_pl, body_pl, html_content, is_active")
    .eq("template_key", "shop_product_alert")
    .maybeSingle();

  const htmlSource = template?.body_pl || template?.html_content || "";
  const fromTemplate = template?.is_active !== false && Boolean(htmlSource.trim());

  const { subject, body } = resolveShopProductAlertEmailContent(
    input,
    template || null,
  );

  return { subject, body, fromTemplate };
}