
import { base44 } from '@/api/base44Client';
import { wrapNetpunktEmailBody } from '@/lib/emailLayout';
import { buildNotificationInsert } from '@/lib/notificationPayload';
import { fetchAdminUserProfiles } from '@/lib/adminUsersClient';

/**
 * Create an in-app notification and optionally send email.
 */
export async function sendNotification({ userId, userEmail, type, title, message, referenceId, referenceType, sendEmail = false }) {
  await base44.entities.Notification.create(
    buildNotificationInsert({
      userId,
      userEmail,
      type,
      title,
      message,
      referenceId,
      referenceType,
      priority: ['campaign_budget_low', 'system'].includes(type) ? 'high' : 'medium',
    }),
  );

  if (sendEmail && userEmail) {
    const safeTitle = String(title).replace(/</g, '&lt;');
    const safeMessage = String(message).replace(/</g, '&lt;');
    const body = wrapNetpunktEmailBody({
      heading: safeTitle,
      innerHtml: `<p style="color:#cbd5e1;line-height:1.6">${safeMessage}</p>`,
      showAccountLine: true,
    });
    const mail = await base44.integrations.Core.SendEmail({
      to: userEmail,
      from_name: 'netpunkt.pl',
      subject: title,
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
