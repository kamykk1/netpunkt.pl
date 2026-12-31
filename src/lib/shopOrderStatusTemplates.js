/** Szablony komunikatów dla użytkownika przy zmianie statusu zamówienia. */

export const SHOP_ORDER_STATUSES = {
  pending: { label: 'Oczekuje realizacji', adminOnly: false },
  processing: { label: 'W realizacji', adminOnly: false },
  ordered_at_supplier: { label: 'Zamówione u dostawcy', adminOnly: false },
  shipped: { label: 'Wysłane', adminOnly: false },
  delivered: { label: 'Dostarczone', adminOnly: false },
  completed: { label: 'Zamknięte', adminOnly: false },
  cancelled: { label: 'Anulowane', adminOnly: false },
  awaiting_payment: { label: 'Oczekuje płatności', adminOnly: false },
};

export const STATUS_MESSAGE_TEMPLATES = {
  processing: 'Przyjęliśmy zamówienie do realizacji. Wkrótce damy znać o kolejnym kroku.',
  ordered_at_supplier: 'Złożyliśmy zamówienie u dostawcy zewnętrznego. Czekamy na potwierdzenie i wysyłkę.',
  shipped: 'Paczka została nadana. Gdy tylko będzie to możliwe, śledź przesyłkę pod podanym linkiem.',
  delivered: 'Przesyłka została dostarczona. Dziękujemy za zakup!',
  completed: 'Zamówienie zostało zakończone.',
  cancelled: 'Zamówienie zostało anulowane. Skontaktuj się z supportem w razie pytań.',
};