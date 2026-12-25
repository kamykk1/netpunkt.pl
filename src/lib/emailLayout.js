/**
 * Wspólny layout HTML wiadomości e-mail (jak szablon resetu hasła).
 * Używaj {{…}} — backend podmienia znaczniki przy wysyłce.
 */

export const NETPUNKT_EMAIL_LOGO_URL = 'https://netpunkt.pl/email/netPunkt-logo.svg';
export const NETPUNKT_BOLT_LOGO_URL = 'https://netpunkt.pl/email/netPunkt-bolt.svg';
export const NETPUNKT_SITE_URL = 'https://netpunkt.pl';

const OUTER =
  'font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0';

const META_FOOTER = `<p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>`;

/**
 * Nagłówek marki: opcjonalna ikona punktów (piorun) + logo tekstowe lub własny URL.
 * @param {{ showBolt?: boolean, logoUrl?: string | null }} opts
 */
export function buildEmailBrandHeader({ showBolt = true, logoUrl = NETPUNKT_EMAIL_LOGO_URL } = {}) {
  const boltCell = showBolt
    ? `<td style="vertical-align:middle;padding-right:10px">
        <img src="${NETPUNKT_BOLT_LOGO_URL}" alt="Punkty netPunkt" width="36" height="36" style="display:block;border:0"/>
      </td>`
    : '';
  const logoSrc = logoUrl || NETPUNKT_EMAIL_LOGO_URL;
  return `<div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none;display:inline-block">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto">
        <tr>
          ${boltCell}
          <td style="vertical-align:middle">
            <img src="${logoSrc}" alt="netpunkt.pl" width="180" height="40" style="display:block;max-width:180px;height:auto;border:0"/>
          </td>
        </tr>
      </table>
    </a>
  </div>`;
}

/**
 * @param {{ heading: string, innerHtml: string, showAccountLine?: boolean, showBolt?: boolean, logoUrl?: string | null }} opts
 */
export function wrapNetpunktEmailBody({
  heading,
  innerHtml,
  showAccountLine = true,
  showBolt = true,
  logoUrl = NETPUNKT_EMAIL_LOGO_URL,
}) {
  const accountLine = showAccountLine ? META_FOOTER : '';
  const header = buildEmailBrandHeader({ showBolt, logoUrl });
  return `<div style="${OUTER}">
  ${header}
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">${heading}</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  ${innerHtml}
  ${accountLine}
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>`;
}