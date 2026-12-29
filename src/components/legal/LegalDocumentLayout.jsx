import React from 'react';
import { Link } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { createPageUrl } from '@/utils';

/** Wspólny układ stron prawnych / informacyjnych (czytelne dla recenzenta AdSense). */
export default function LegalDocumentLayout({
  title,
  lead,
  children,
  bodyHtml = '',
  updated = '25 grudnia 2026',
}) {
  const sanitized = bodyHtml?.trim()
    ? DOMPurify.sanitize(bodyHtml, { USE_PROFILES: { html: true } })
    : '';
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <article className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-10 prose prose-slate prose-headings:text-slate-900 max-w-none">
        <header className="not-prose mb-8 border-b border-slate-100 pb-6">
          <p className="text-xs uppercase tracking-wide text-purple-600 font-semibold">netpunkt.pl</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{title}</h1>
          {lead && <p className="text-slate-600 mt-3 text-base leading-relaxed">{lead}</p>}
          <p className="text-xs text-slate-400 mt-4">Ostatnia aktualizacja: {updated}</p>
        </header>
        {sanitized ? (
          <div
            className="legal-doc-html text-slate-700 text-sm sm:text-base leading-relaxed space-y-4 prose prose-slate max-w-none"
            dangerouslySetInnerHTML={{ __html: sanitized }}
          />
        ) : (
          <div className="text-slate-700 text-sm sm:text-base leading-relaxed space-y-4">{children}</div>
        )}
        <footer className="not-prose mt-10 pt-6 border-t border-slate-100 flex flex-wrap gap-4 text-sm">
          <Link to={createPageUrl('About')} className="text-purple-700 hover:underline">O nas</Link>
          <Link to={createPageUrl('Contact')} className="text-purple-700 hover:underline">Kontakt</Link>
          <Link to={createPageUrl('PrivacyPolicy')} className="text-purple-700 hover:underline">Polityka prywatności</Link>
          <Link to={createPageUrl('TermsOfService')} className="text-purple-700 hover:underline">Regulamin</Link>
          <Link to={createPageUrl('GameRulesHub')} className="text-purple-700 hover:underline">Zasady gier</Link>
          <Link to="/" className="text-slate-500 hover:underline">Strona główna</Link>
        </footer>
      </article>
    </div>
  );
}