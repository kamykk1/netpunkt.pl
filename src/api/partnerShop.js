import { supabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';

/** Pobiera link śledzący i rejestruje klik (prowizja z zakupu na platformie partnerskiej). */
export async function getAffiliateRedirectUrl(offerId) {
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session) throw new Error('Zaloguj się, aby przejść do sklepu partnerskiego.');

  const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=affiliate-redirect');
  const res = await fetch(url, {
    method: 'POST',
    headers: supabaseAuthHeaders(session.session.access_token),
    body: JSON.stringify({ offer_id: offerId }),
  });
  const { data, parseError } = await readFunctionsJson(res);
  if (parseError) throw new Error(parseError);
  if (!res.ok) throw new Error(data?.error || `Błąd ${res.status}`);
  if (!data?.tracking_url) throw new Error('Brak linku partnerskiego do tej oferty.');
  return data.tracking_url;
}