import { sanitizeExternalUrl } from '@/lib/safeUrl';

/**
 * Otwiera pustą kartę w trakcie gestu użytkownika (klik).
 * Bez „noopener” w features — inaczej nowoczesne przeglądarki zwracają null i po await otwiera się ta sama karta.
 */
export function prepareExternalPopup(loadingMessage = 'Ładowanie sklepu partnerskiego…') {
  if (typeof window === 'undefined') return null;
  const win = window.open('about:blank', '_blank');
  if (!win) return null;
  try {
    win.opener = null;
    const doc = win.document;
    doc.title = 'NetPunkt';
    const body = doc.body;
    if (body) {
      body.style.margin = '0';
      body.style.fontFamily = 'system-ui, sans-serif';
      body.style.padding = '2rem';
      body.style.color = '#0f172a';
      body.textContent = loadingMessage;
    }
  } catch {
    /* ignoruj — docelowy URL i tak załaduje kartę */
  }
  return win;
}

/**
 * Ustawia URL w wcześniej otwartej karcie lub otwiera nową.
 * @returns {'popup' | 'same_tab' | false}
 */
export function navigateExternalPopup(win, url) {
  const safe = sanitizeExternalUrl(url);
  if (!safe) return false;

  if (win && !win.closed) {
    try {
      win.location.replace(safe);
      try {
        win.opener = null;
      } catch {
        /* */
      }
      return 'popup';
    } catch {
      try {
        win.close();
      } catch {
        /* */
      }
    }
  }

  const fallback = window.open(safe, '_blank');
  if (fallback) {
    try {
      fallback.opener = null;
    } catch {
      /* */
    }
    return 'popup';
  }

  window.location.assign(safe);
  return 'same_tab';
}