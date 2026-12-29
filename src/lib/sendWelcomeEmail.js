/**
 * Wysyła jednorazowy mail powitalny po rejestracji (edge send-welcome-email).
 * Błąd wysyłki nie blokuje rejestracji — logowane w konsoli.
 */
async function callWelcomeEdge(kind) {
  const { callEdgeFunction } = await import('@/lib/functionsHttp');
  await callEdgeFunction('/functions/v1/send-welcome-email', {
    method: 'POST',
    body: kind ? { kind } : {},
  });
}

/** Mail powitalny użytkownika (szablon welcome). */
export async function requestWelcomeEmailAfterSignup() {
  try {
    await callWelcomeEdge('user');
  } catch (err) {
    console.warn('welcome email:', err?.message || err);
  }
}

/** Mail powitalny reklamodawcy (szablon welcome_advertiser). */
export async function requestWelcomeAdvertiserEmail() {
  try {
    await callWelcomeEdge('advertiser');
  } catch (err) {
    console.warn('welcome advertiser email:', err?.message || err);
  }
}