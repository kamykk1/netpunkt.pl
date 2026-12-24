/** Wspólny layout HTML — zgodny z src/lib/emailLayout.js */

export const NETPUNKT_EMAIL_LOGO_URL = "https://netpunkt.pl/email/netpunkt-logo.svg";

const OUTER =
  "font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0";

const META_FOOTER =
  '<p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>';

export function wrapNetpunktEmailBody(opts: {
  heading: string;
  innerHtml: string;
  showAccountLine?: boolean;
}): string {
  const { heading, innerHtml, showAccountLine = true } = opts;
  const accountLine = showAccountLine ? META_FOOTER : "";
  return `<div style="${OUTER}">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="${NETPUNKT_EMAIL_LOGO_URL}" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">${heading}</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  ${innerHtml}
  ${accountLine}
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>`;
}