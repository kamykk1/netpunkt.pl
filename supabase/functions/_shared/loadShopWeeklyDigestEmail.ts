import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  resolveShopWeeklyDigestEmailContent,
  type ShopWeeklyDigestEmailInput,
} from "./shopWeeklyDigestEmailPlaceholders.ts";

export async function loadShopWeeklyDigestEmail(
  service: SupabaseClient,
  input: ShopWeeklyDigestEmailInput,
): Promise<{ subject: string; body: string; fromTemplate: boolean }> {
  const { data: template } = await service
    .from("email_templates")
    .select("subject_pl, body_pl, html_content, is_active")
    .eq("template_key", "shop_weekly_digest")
    .maybeSingle();

  const htmlSource = template?.body_pl || template?.html_content || "";
  const fromTemplate = template?.is_active !== false && Boolean(htmlSource.trim());

  const { subject, body } = resolveShopWeeklyDigestEmailContent(
    input,
    template || null,
  );

  return { subject, body, fromTemplate };
}