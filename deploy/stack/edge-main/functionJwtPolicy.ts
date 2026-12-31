/** Zgodne z ../../supabase/config.toml — verify_jwt per funkcja. */
export const FUNCTION_VERIFY_JWT: Record<string, boolean> = {
  "draw-contest-winner": true,
  "partner-postback": false,
  "affiliate-postback": false,
  "offerwall-postback": false,
  "sync-sp-products": false,
  "process-withdrawal": true,
  "proxy-admin-award-points": true,
  "proxy-advertiser-topup": true,
  "proxy-award-points": true,
  "proxy-award-referral-bonus": true,
  "proxy-generate-random-login": true,
  "proxy-money2money": true,
  "proxy-comperialead": true,
  "proxy-shop-purchase": true,
  "import-shop-product": true,
  "sync-shop-product-media": true,
  "shop-stripe-webhook": false,
  "proxy-sp-products": true,
  "proxy-td-products": true,
  "send-campaign": true,
  "send-welcome-email": true,
  "send-password-reset": false,
  "public-client-config": false,
  "sync-partner-products": true,
  "proxy-affiliate-products": true,
  "game-action": true,
  "pregame-affiliate": true,
  "send-game-chat": true,
  "public-financial-offers": false,
  "cashback-redirect": false,
  "cashback-postback": false,
  "cashback-sync": true,
};

export function functionRequiresJwt(slug: string): boolean {
  return FUNCTION_VERIFY_JWT[slug] ?? true;
}