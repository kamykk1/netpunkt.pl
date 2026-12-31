import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { SHOP_ORDER_STATUS_LABELS } from "./shopOrderStatusEmail.ts";
import {
  resolveShopOrderStatusEmailContent,
  type ShopOrderEmailInput,
} from "./shopOrderEmailPlaceholders.ts";

export async function loadShopOrderStatusEmail(
  service: SupabaseClient,
  opts: Omit<ShopOrderEmailInput, "statusLabel">,
): Promise<{ subject: string; body: string; fromTemplate: boolean }> {
  const statusLabel = SHOP_ORDER_STATUS_LABELS[opts.status] || opts.status;
  const input: ShopOrderEmailInput = { ...opts, statusLabel };

  const { data: template } = await service
    .from("email_templates")
    .select("subject_pl, body_pl, html_content, is_active")
    .eq("template_key", "shop_order_status")
    .maybeSingle();

  const useTemplate = template?.is_active !== false
    && Boolean(template?.body_pl?.trim() || template?.html_content?.trim());

  const { subject, body } = resolveShopOrderStatusEmailContent(
    input,
    useTemplate ? template : null,
  );

  return { subject, body, fromTemplate: useTemplate };
}