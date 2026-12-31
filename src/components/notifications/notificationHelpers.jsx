
import { base44 } from '@/api/base44Client';
import { wrapNetpunktEmailBody } from '@/lib/emailLayout';
import { applyEmailPlaceholders, membershipLevelName } from '@/lib/emailPlaceholders';
import {
  toShopOrderEmailInput,
  resolveShopOrderStatusEmailContent,
} from '@/lib/shopOrderEmailPlaceholders';
import { NETPUNKT_SITE_URL } from '@/lib/emailLayout';
import { buildNotificationInsert } from '@/lib/notificationPayload';
import { fetchAdminUserProfiles } from '@/lib/adminUsersClient';

/**
 * Create an in-app notification and optionally send email.
 */
export async function sendNotification({
  userId,
  userEmail,
  type,
  title,
  message,
  referenceId,
  referenceType,
  sendEmail = false,
  link,
  shopOrderEmail,
}) {
  let emailOn = sendEmail;
  let notifyProfile = null;
  if (emailOn && userId) {
    try {
      const rows = await base44.entities.User.filter({ id: userId }, null, 1);
      notifyProfile = rows?.[0] || null;
      if (notifyProfile && notifyProfile.email_notifications === false) emailOn = false;
    } catch {
      /* zostaw sendEmail jak podano */
    }
  }

  await base44.entities.Notification.create(
    buildNotificationInsert({
      userId,
      userEmail,
      type,
      title,
      message,
      referenceId,
      referenceType,
      link,
      priority: ['campaign_budget_low', 'system'].includes(type) ? 'high' : 'medium',
    }),
  );

  if (emailOn && userEmail) {
    let subject = title;
    let body;
    if (type === 'order_update' && shopOrderEmail) {
      const input = toShopOrderEmailInput(shopOrderEmail);
      let dbTemplate = null;
      try {
        const tplRows = await base44.entities.EmailTemplate.filter(
          { template_key: 'shop_order_status' },
          null,
          1,
        );
        dbTemplate = tplRows?.[0] || null;
      } catch {
        dbTemplate = null;
      }
      const built = resolveShopOrderStatusEmailContent(input, dbTemplate);
      subject = built.subject;
      body = built.body;
      const level = notifyProfile?.membership_level ?? 1;
      const personalization = {
        site_url: NETPUNKT_SITE_URL,
        display_name: notifyProfile?.display_name || userEmail?.split('@')[0] || 'Użytkowniku',
        email: userEmail,
        login: notifyProfile?.login || '',
        points_balance: notifyProfile?.points_balance ?? 0,
        membership_level: level,
        membership_name: membershipLevelName(level),
        referral_code: notifyProfile?.referral_code || '',
      };
      subject = applyEmailPlaceholders(subject, personalization);
      body = applyEmailPlaceholders(body, personalization);
    } else {
      const safeTitle = String(title).replace(/</g, '&lt;');
      const safeMessage = String(message).replace(/</g, '&lt;');
      body = wrapNetpunktEmailBody({
        heading: safeTitle,
        innerHtml: `<p style="color:#cbd5e1;line-height:1.6">${safeMessage}</p>`,
        showAccountLine: true,
      });
    }
    const mail = await base44.integrations.Core.SendEmail({
      to: userEmail,
      from_name: 'netpunkt.pl',
      subject,
      body,
    });
    if (mail?.success === false && mail?.configured === false) {
      console.warn('SendEmail: brak RESEND_API_KEY na serwerze.');
    }
  }
}

/** Notify all admins */
export async function notifyAdmins({ type, title, message, referenceId, referenceType }) {
  const profiles = await fetchAdminUserProfiles(200);
  const admins = profiles.filter((p) => p.is_moderator);
  await Promise.all(
    admins.map((admin) =>
      sendNotification({
        userId: admin.id,
        userEmail: admin.email,
        type,
        title,
        message,
        referenceId,
        referenceType,
      }),
    ),
  );
}
