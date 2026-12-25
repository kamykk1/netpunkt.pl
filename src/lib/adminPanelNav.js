/** Przełączenie zakładki panelu admina bez przeładowania strony. */
export function navigateAdminTab(tabId) {
  try {
    sessionStorage.setItem('admin-active-tab', tabId);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('admin-panel-tab', { detail: { tab: tabId } }));
}