/**
 * Wysyła jednorazowy mail powitalny po rejestracji (edge send-welcome-email).
 * Błąd wysyłki nie blokuje rejestracji — logowane w konsoli.
 */
export async function requestWelcomeEmailAfterSignup() {
  try {
    const { callEdgeFunction } = await import('@/lib/functionsHttp');
    await callEdgeFunction('/functions/v1/send-welcome-email', {
      method: 'POST',
      body: {},
    });
  } catch (err) {
    console.warn('welcome email:', err?.message || err);
  }
}