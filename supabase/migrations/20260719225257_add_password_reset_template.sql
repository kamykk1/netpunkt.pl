/*
# Extend email_templates for admin-managed password reset email

## Problem
The AdminEmailTemplates UI uses columns (template_key, subject_pl, subject_en,
body_pl, body_en, is_active) that do not exist on public.email_templates, so
no template rows could be saved and the password_reset template was never
seeded. The "forgot password" flow therefore had no admin-editable email.

## Changes

### 1. New columns on public.email_templates (all nullable, idempotent)
- `template_key` text UNIQUE — stable key (e.g. 'password_reset')
- `subject_pl` text — Polish subject line
- `subject_en` text — English subject line
- `body_pl` text — Polish HTML body
- `body_en` text — English HTML body
- `is_active` boolean default true — admin can toggle

The existing columns (name, subject, html_content, text_content, variables,
created_by, created_date, updated_date) are kept untouched for backwards
compatibility with the send-campaign edge function.

### 2. RLS policies (admin-only write, authenticated read)
- SELECT: authenticated can read (needed for app/edge functions)
- INSERT / UPDATE / DELETE: only users where user_profiles.is_moderator = true

### 3. Seed the password_reset template
Insert a default Polish password reset template under template_key =
'password_reset' if one does not already exist. The body uses
{{full_name}} and {{reset_link}} variables.

## Security
- Only moderators (admins) can create/update/delete email templates.
- No public/anon writes.
- Existing RLS on the table stays enabled.
*/

ALTER TABLE public.email_templates
  ADD COLUMN IF NOT EXISTS template_key text,
  ADD COLUMN IF NOT EXISTS subject_pl text,
  ADD COLUMN IF NOT EXISTS subject_en text,
  ADD COLUMN IF NOT EXISTS body_pl text,
  ADD COLUMN IF NOT EXISTS body_en text,
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS email_templates_template_key_key
  ON public.email_templates (template_key)
  WHERE template_key IS NOT NULL;

DROP POLICY IF EXISTS "select_email_templates" ON public.email_templates;
CREATE POLICY "select_email_templates"
ON public.email_templates FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_insert_email_templates" ON public.email_templates;
CREATE POLICY "admin_insert_email_templates"
ON public.email_templates FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.is_moderator)
);

DROP POLICY IF EXISTS "admin_update_email_templates" ON public.email_templates;
CREATE POLICY "admin_update_email_templates"
ON public.email_templates FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.is_moderator)
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.is_moderator)
);

DROP POLICY IF EXISTS "admin_delete_email_templates" ON public.email_templates;
CREATE POLICY "admin_delete_email_templates"
ON public.email_templates FOR DELETE
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.is_moderator)
);

-- Seed default password_reset template (idempotent)
INSERT INTO public.email_templates
  (template_key, name, subject, subject_pl, html_content, body_pl, variables, is_active)
SELECT
  'password_reset',
  'Reset hasła',
  'Reset hasła — netpunkt.pl',
  'Reset hasła — netpunkt.pl',
  '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
     <h1 style="color:#a78bfa;margin-top:0">Reset hasła</h1>
     <p>Cześć <strong>{{full_name}}</strong>,</p>
     <p>Otrzymaliśmy prośbę o reset hasła do Twojego konta netpunkt.pl.</p>
     <p>Kliknij poniższy przycisk, aby ustawić nowe hasło:</p>
     <p style="text-align:center;margin:24px 0">
       <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Ustaw nowe hasło</a>
     </p>
     <p style="color:#94a3b8;font-size:13px">Jeśli to nie Ty prosiłeś o reset, zignoruj tę wiadomość — Twoje hasło pozostanie niezmienione.</p>
     <p style="color:#94a3b8;font-size:13px">Twój login to: <strong>{{email}}</strong></p>
     <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
     <p style="color:#64748b;font-size:12px">netpunkt.pl — Zarabiaj punkty, grając i oglądając reklamy</p>
   </div>',
  '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#0f0f18;border:1px solid #8b5cf6;padding:32px;border-radius:12px;color:#e2e8f0">
     <h1 style="color:#a78bfa;margin-top:0">Reset hasła</h1>
     <p>Cześć <strong>{{full_name}}</strong>,</p>
     <p>Otrzymaliśmy prośbę o reset hasła do Twojego konta netpunkt.pl.</p>
     <p>Kliknij poniższy przycisk, aby ustawić nowe hasło:</p>
     <p style="text-align:center;margin:24px 0">
       <a href="{{reset_link}}" style="display:inline-block;background:linear-gradient(90deg,#7c3aed,#06b6d4);color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Ustaw nowe hasło</a>
     </p>
     <p style="color:#94a3b8;font-size:13px">Jeśli to nie Ty prosiłeś o reset, zignoruj tę wiadomość — Twoje hasło pozostanie niezmienione.</p>
     <p style="color:#94a3b8;font-size:13px">Twój login to: <strong>{{email}}</strong></p>
     <hr style="border:0;border-top:1px solid #1e293b;margin:24px 0">
     <p style="color:#64748b;font-size:12px">netpunkt.pl — Zarabiaj punkty, grając i oglądając reklamy</p>
   </div>',
  '{{full_name}}, {{email}}, {{reset_link}}',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates WHERE template_key = 'password_reset'
);
