/** Walidacja adresu dostawy (sklep portali). */

const PL_POSTAL = /^\d{2}-\d{3}$/;
const PHONE_LOOSE = /^[\d+\s()-]{7,20}$/;

export function validateMarketplaceDelivery(details: Record<string, unknown>): string | null {
  const email = String(details.email ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Nieprawidłowy adres e-mail.";

  const postal = String(details.postal_code ?? "").trim();
  if (!PL_POSTAL.test(postal)) return "Kod pocztowy w formacie XX-XXX (Polska).";

  const phone = String(details.phone_number ?? "").trim();
  if (!PHONE_LOOSE.test(phone)) return "Numer telefonu wygląda na nieprawidłowy.";

  return null;
}