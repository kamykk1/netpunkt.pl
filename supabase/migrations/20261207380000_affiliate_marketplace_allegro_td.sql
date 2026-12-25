/*
  Sklep partnerski: marketplace (AliExpress / Allegro) + ustawienia sieci.
*/
ALTER TABLE public.affiliate_offers
  ADD COLUMN IF NOT EXISTS marketplace text NOT NULL DEFAULT 'aliexpress';

CREATE INDEX IF NOT EXISTS idx_affiliate_offers_marketplace
  ON public.affiliate_offers (marketplace);

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  ('admitad_allegro_campaign_id', '', 'text', 'affiliate', 'Admitad — ID kampanii Allegro'),
  ('mylead_allegro_campaign_id', '', 'text', 'affiliate', 'MyLead — kampania Allegro (opcjonalnie)'),
  ('affiliate_sync_tradedoubler', 'true', 'boolean', 'affiliate', 'Import ofert TradeDoubler do sklepu partnerskiego')
ON CONFLICT (setting_key) DO NOTHING;