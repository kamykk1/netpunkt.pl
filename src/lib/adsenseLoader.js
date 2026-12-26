/**
 * Google AdSense — wspólne ładowanie skryptu (tylko po zgodzie marketingowej).
 */

let scriptPromise = null;

export function normalizeAdsenseClientId(client) {
  const raw = String(client || '').trim();
  if (!raw) return '';
  if (raw.startsWith('ca-pub-')) return raw;
  if (/^\d+$/.test(raw)) return `ca-pub-${raw}`;
  return raw;
}

export function publisherIdFromClient(client) {
  const id = normalizeAdsenseClientId(client);
  const m = id.match(/^ca-pub-(\d+)$/i);
  return m ? m[1] : '';
}

/** Ładuje skrypt adsbygoogle raz na stronę. */
export function loadAdsenseScript(clientId) {
  const client = normalizeAdsenseClientId(clientId);
  if (!client) return Promise.reject(new Error('Brak AdSense client ID'));

  if (typeof window === 'undefined') return Promise.resolve(client);

  const existing = document.getElementById('adsbygoogle-script');
  if (existing || window.adsbygoogle) {
    return Promise.resolve(client);
  }

  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    if (document.getElementById('adsbygoogle-script')) {
      resolve(client);
      return;
    }
    const s = document.createElement('script');
    s.id = 'adsbygoogle-script';
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    s.onload = () => resolve(client);
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Nie udało się załadować skryptu AdSense'));
    };
    document.head.appendChild(s);
  });

  return scriptPromise;
}

/** Wstawia jednostkę display w kontenerze (czyści poprzednią). */
export async function mountAdsenseUnit(container, { clientId, slotId, format = 'auto', fullWidthResponsive = true }) {
  if (!container || !slotId) return false;
  const client = normalizeAdsenseClientId(clientId);
  if (!client) return false;

  await loadAdsenseScript(client);
  container.innerHTML = '';
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.style.display = 'block';
  ins.setAttribute('data-ad-client', client);
  ins.setAttribute('data-ad-slot', String(slotId));
  ins.setAttribute('data-ad-format', format);
  if (fullWidthResponsive) {
    ins.setAttribute('data-full-width-responsive', 'true');
  }
  container.appendChild(ins);
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    return true;
  } catch {
    return false;
  }
}