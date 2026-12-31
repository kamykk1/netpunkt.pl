/** Rozpoznanie przewoźnika po URL śledzenia. */

const CARRIERS = [
  { id: 'inpost', label: 'InPost', re: /inpost\.|paczkomat/i },
  { id: 'dhl', label: 'DHL', re: /dhl\.|dhlparcel/i },
  { id: 'dpd', label: 'DPD', re: /dpd\.|tracktrace\.dpd/i },
  { id: 'ups', label: 'UPS', re: /ups\.com/i },
  { id: 'fedex', label: 'FedEx', re: /fedex\.com/i },
  { id: 'poczta', label: 'Poczta Polska', re: /poczta-polska|emonitoring\.poczta/i },
  { id: 'aliexpress', label: 'AliExpress', re: /track\.aliexpress|cainiao/i },
];

export function detectTrackingCarrier(url) {
  if (!url || typeof url !== 'string') return null;
  const hit = CARRIERS.find((c) => c.re.test(url));
  return hit?.id || 'other';
}

export function trackingCarrierLabel(id) {
  return CARRIERS.find((c) => c.id === id)?.label || 'Kurier';
}

export function isValidHttpUrl(raw) {
  try {
    const u = new URL(String(raw).trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}