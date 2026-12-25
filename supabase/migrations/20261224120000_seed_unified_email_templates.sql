/*
# Ujednolicone szablony e-mail (layout jak reset hasła + logo netpunkt.pl)
Seeds/updates all template_key rows in email_templates.
*/


INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'welcome',
  'Email powitalny',
  'Witaj na netpunkt.pl',
  'Witaj na netpunkt.pl',
  'Welcome to netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Witaj na netpunkt.pl</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Otrzymałeś konto na <strong>netpunkt.pl</strong>. Zbieraj punkty, graj online i wymieniaj nagrody.</p>
  <p>Twój kod polecający: <strong>{{referral_code}}</strong></p>
  <p>Bonus powitalny: <strong>{{bonus_points}}</strong> pkt.</p>
  <p style="text-align:center;margin:24px 0">
    <a href="{{site_url}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Wejdź na netpunkt.pl</a>
  </p>
  <p style="color:#94a3b8;font-size:13px">E-mail konta: <strong>{{email}}</strong></p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Witaj na netpunkt.pl</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Otrzymałeś konto na <strong>netpunkt.pl</strong>. Zbieraj punkty, graj online i wymieniaj nagrody.</p>
  <p>Twój kod polecający: <strong>{{referral_code}}</strong></p>
  <p>Bonus powitalny: <strong>{{bonus_points}}</strong> pkt.</p>
  <p style="text-align:center;margin:24px 0">
    <a href="{{site_url}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Wejdź na netpunkt.pl</a>
  </p>
  <p style="color:#94a3b8;font-size:13px">E-mail konta: <strong>{{email}}</strong></p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Welcome to netpunkt.pl</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Your netpunkt.pl account is ready. Earn points, play games, and redeem rewards.</p>
  <p>Your referral code: <strong>{{referral_code}}</strong></p>
  <p>Welcome bonus: <strong>{{bonus_points}}</strong> pts.</p>
  <p style="text-align:center;margin:24px 0">
    <a href="{{site_url}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Go to netpunkt.pl</a>
  </p>
  <p style="color:#94a3b8;font-size:13px">Account email: <strong>{{email}}</strong></p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{bonus_points}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;

INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'welcome_advertiser',
  'Powitanie reklamodawcy',
  'Konto reklamodawcy — netpunkt.pl',
  'Konto reklamodawcy — netpunkt.pl',
  'Advertiser account — netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Konto reklamodawcy</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Twoje konto reklamodawcy dla firmy <strong>{{company_name}}</strong> jest aktywne.</p>
<p>Możesz tworzyć kampanie i zarządzać budżetem w panelu reklamodawcy.</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/AdvertiserPanel" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Panel reklamodawcy</a>
</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Konto reklamodawcy</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Twoje konto reklamodawcy dla firmy <strong>{{company_name}}</strong> jest aktywne.</p>
<p>Możesz tworzyć kampanie i zarządzać budżetem w panelu reklamodawcy.</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/AdvertiserPanel" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Panel reklamodawcy</a>
</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Advertiser account</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Your advertiser account for <strong>{{company_name}}</strong> is active.</p>
<p>Create campaigns and manage your budget in the advertiser panel.</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/AdvertiserPanel" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Advertiser panel</a>
</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{company_name}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;

INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'withdrawal_pending',
  'Wypłata oczekuje',
  'Wypłata oczekuje — netpunkt.pl',
  'Wypłata oczekuje — netpunkt.pl',
  'Withdrawal pending — netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Wypłata w realizacji</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Zarejestrowaliśmy Twoją wypłatę.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Kwota: <strong>{{amount}}</strong></li>
  <li>Metoda: <strong>{{method}}</strong></li>
</ul>
<p style="color:#94a3b8;font-size:13px">Wypłata zostanie zweryfikowana przez administratora.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Wypłata w realizacji</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Zarejestrowaliśmy Twoją wypłatę.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Kwota: <strong>{{amount}}</strong></li>
  <li>Metoda: <strong>{{method}}</strong></li>
</ul>
<p style="color:#94a3b8;font-size:13px">Wypłata zostanie zweryfikowana przez administratora.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Withdrawal pending</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>We registered your withdrawal request.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Amount: <strong>{{amount}}</strong></li>
  <li>Method: <strong>{{method}}</strong></li>
</ul>
<p style="color:#94a3b8;font-size:13px">An admin will verify your payout.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{amount}}, {{method}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;

INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'withdrawal_completed',
  'Wypłata zrealizowana',
  'Wypłata zrealizowana — netpunkt.pl',
  'Wypłata zrealizowana — netpunkt.pl',
  'Withdrawal completed — netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Wypłata zrealizowana</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Twoja wypłata została zrealizowana.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Kwota: <strong>{{amount}}</strong></li>
  <li>Metoda: <strong>{{method}}</strong></li>
  <li>Data: <strong>{{date}}</strong></li>
</ul>
<p>Dziękujemy za korzystanie z netpunkt.pl.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Wypłata zrealizowana</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Twoja wypłata została zrealizowana.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Kwota: <strong>{{amount}}</strong></li>
  <li>Metoda: <strong>{{method}}</strong></li>
  <li>Data: <strong>{{date}}</strong></li>
</ul>
<p>Dziękujemy za korzystanie z netpunkt.pl.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Withdrawal completed</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Your withdrawal has been completed.</p>
<ul style="color:#cbd5e1;line-height:1.6">
  <li>Amount: <strong>{{amount}}</strong></li>
  <li>Method: <strong>{{method}}</strong></li>
  <li>Date: <strong>{{date}}</strong></li>
</ul>
<p>Thank you for using netpunkt.pl.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{amount}}, {{method}}, {{date}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;

INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'password_reset',
  'Reset hasła',
  'Reset hasła — netpunkt.pl',
  'Reset hasła — netpunkt.pl',
  'Password reset — netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Reset hasła</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Otrzymaliśmy prośbę o reset hasła do Twojego konta.</p>
<p>Kliknij przycisk, aby ustawić nowe hasło:</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Ustaw nowe hasło</a>
</p>
<p style="color:#94a3b8;font-size:13px">Jeśli to nie Ty — zignoruj wiadomość. Adres e-mail: <strong>{{email}}</strong></p>
  
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Reset hasła</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Otrzymaliśmy prośbę o reset hasła do Twojego konta.</p>
<p>Kliknij przycisk, aby ustawić nowe hasło:</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Ustaw nowe hasło</a>
</p>
<p style="color:#94a3b8;font-size:13px">Jeśli to nie Ty — zignoruj wiadomość. Adres e-mail: <strong>{{email}}</strong></p>
  
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Password reset</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>We received a password reset request for your account.</p>
<p>Click the button to set a new password:</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Set new password</a>
</p>
<p style="color:#94a3b8;font-size:13px">If this wasn''t you, ignore this email. Account: <strong>{{email}}</strong></p>
  
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{reset_link}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;

INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'referral_bonus',
  'Bonus za polecenie',
  'Bonus za polecenie — netpunkt.pl',
  'Bonus za polecenie — netpunkt.pl',
  'Referral bonus — netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Bonus za polecenie</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Otrzymałeś bonus za polecenie użytkownika <strong>{{referred_user}}</strong>.</p>
<p>Kwota bonusu: <strong>{{bonus_amount}}</strong> pkt.</p>
<p>Punkty zostały dodane do salda <strong>{{points_balance}}</strong>.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Bonus za polecenie</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Otrzymałeś bonus za polecenie użytkownika <strong>{{referred_user}}</strong>.</p>
<p>Kwota bonusu: <strong>{{bonus_amount}}</strong> pkt.</p>
<p>Punkty zostały dodane do salda <strong>{{points_balance}}</strong>.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Referral bonus</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>You earned a referral bonus for <strong>{{referred_user}}</strong>.</p>
<p>Bonus amount: <strong>{{bonus_amount}}</strong> pts.</p>
<p>Points were added to your balance <strong>{{points_balance}}</strong>.</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{bonus_amount}}, {{referred_user}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;

INSERT INTO public.email_templates (
  template_key, name, subject, subject_pl, subject_en,
  html_content, body_pl, body_en, variables, is_active
) VALUES (
  'level_up',
  'Awans poziomu',
  'Awans poziomu — netpunkt.pl',
  'Awans poziomu — netpunkt.pl',
  'Level up — netpunkt.pl',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Awans poziomu</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Gratulacje — awansowałeś z poziomu <strong>{{previous_level}}</strong> na <strong>{{new_level}}</strong>!</p>
<p>{{benefits}}</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/Profile" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Zobacz profil</a>
</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Awans poziomu</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Gratulacje — awansowałeś z poziomu <strong>{{previous_level}}</strong> na <strong>{{new_level}}</strong>!</p>
<p>{{benefits}}</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/Profile" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Zobacz profil</a>
</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
  <div style="text-align:center;margin-bottom:20px">
    <a href="{{site_url}}" style="text-decoration:none">
      <img src="https://netpunkt.pl/email/netpunkt-logo.svg" alt="netpunkt.pl" width="180" height="40" style="display:inline-block;max-width:180px;height:auto;border:0"/>
    </a>
  </div>
  <h1 style="color:#a78bfa;margin:0 0 16px;font-size:22px">Level up</h1>
  <p style="margin:0 0 12px">Cześć <strong>{{full_name}}</strong>,</p>
  <p>Congratulations — you leveled up from <strong>{{previous_level}}</strong> to <strong>{{new_level}}</strong>!</p>
<p>{{benefits}}</p>
<p style="text-align:center;margin:24px 0">
  <a href="{{site_url}}/Profile" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">View profile</a>
</p>
  <p style="color:#94a3b8;font-size:13px;margin:16px 0 0">Twoje konto: login <strong>{{login}}</strong> · poziom <strong>{{membership_level}}</strong> ({{membership_name}})</p>
  <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
  <p style="color:#64748b;font-size:12px;margin:0"><a href="{{site_url}}" style="color:#06b6d4;text-decoration:none">netpunkt.pl</a> — Zarabiaj punkty, grając i oglądając reklamy</p>
</div>',
  '{{full_name}}, {{first_name}}, {{last_name}}, {{login}}, {{email}}, {{referral_code}}, {{points_balance}}, {{membership_level}}, {{membership_name}}, {{new_level}}, {{previous_level}}, {{benefits}}',
  true
)
ON CONFLICT (template_key) WHERE template_key IS NOT NULL
DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  subject_pl = EXCLUDED.subject_pl,
  subject_en = EXCLUDED.subject_en,
  html_content = EXCLUDED.html_content,
  body_pl = EXCLUDED.body_pl,
  body_en = EXCLUDED.body_en,
  variables = EXCLUDED.variables,
  is_active = true;
