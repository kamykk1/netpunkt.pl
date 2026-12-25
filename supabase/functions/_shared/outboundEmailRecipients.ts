/** Skrzynki działów — jedyni zewnętrzni odbiorcy dozwoleni dla zwykłych członków. */
export const NETPUNKT_SITE_INBOXES = new Set([
  "reklama@netpunkt.pl",
  "kontakt@netpunkt.pl",
  "reklamacje@netpunkt.pl",
  "zakupy@netpunkt.pl",
]);

export function maySendToRecipient(opts: {
  isStaff: boolean;
  callerEmail: string | undefined;
  to: string;
}): boolean {
  if (opts.isStaff) return true;
  const to = opts.to.trim().toLowerCase();
  const own = (opts.callerEmail ?? "").trim().toLowerCase();
  if (own && to === own) return true;
  return NETPUNKT_SITE_INBOXES.has(to);
}