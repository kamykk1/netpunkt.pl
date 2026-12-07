/*
  # Sekrety postbacków afiliacyjnych (Admitad / MyLead)

  Wymagane przez affiliate-postback — bez wartości postback jest odrzucany (fail-closed).
*/

INSERT INTO public.site_settings (setting_key, setting_value, setting_type, category, description)
VALUES
  (
    'affiliate_postback_secret',
    '',
    'string',
    'affiliate',
    'Wspólny sekret w URL postbacku afiliacyjnego (?secret=). Nadpisywany per sieć, jeśli ustawiony sekret dedykowany.'
  ),
  (
    'affiliate_postback_secret_admitad',
    '',
    'string',
    'affiliate',
    'Sekret postbacku Admitad (parametr secret/token w URL).'
  ),
  (
    'affiliate_postback_secret_mylead',
    '',
    'string',
    'affiliate',
    'Sekret postbacku MyLead (parametr secret/token w URL).'
  )
ON CONFLICT (setting_key) DO NOTHING;