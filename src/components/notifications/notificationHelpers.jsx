
import { base44 } from '@/api/base44Client';
import { wrapNetpunktEmailBody } from '@/lib/emailLayout';

/**
 * Create an in-app notification and optionally send email.
 */
export async function sendNotification({ userId, userEmail, type, title, message, referenceId, referenceType, sendEmail = false }) {
  await base44.entities.Notification.create({
    user_id: userId,
    user_email: userEmail,
    type,
    title,
    message,
    reference_id: referenceId || null,
    reference_type: referenceType || 'other',
    is_read: false,
    priority: ['campaign_budget_low', 'system'].includes(type) ? 'high' : 'medium',
  });

  if (sendEmail && userEmail) {
    const safeTitle = String(title).replace(/</g, '&lt;');
    const safeMessage = String(message).replace(/</g, '&lt;');
    const body = wrapNetpunktEmailBody({
      heading: safeTitle,
      innerHtml: `<p style="color:#cbd5e1;line-height:1.6">${safeMessage}</p>`,
      showAccountLine: true,
    });
    await base44.integrations.Core.SendEmail({
      to: userEmail,
      from_name: 'netpunkt.pl',
      subject: title,
      body,
    });
  }
}

/** Notify all admins */
export async function notifyAdmins({ type, title, message, referenceId, referenceType }) {
  const admins = await base44.entities.User.filter({ is_moderator: true });
  await Promise.all(admins.map(admin =>
    sendNotification({ userId: admin.id, userEmail: admin.email, type, title, message, referenceId, referenceType })
  ));
}
