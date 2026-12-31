/**
 * Wiersz powiadomienia zgodny z public.notifications (kolumny + link).
 */
export function buildNotificationInsert({
  userId,
  userEmail,
  type,
  title,
  message,
  referenceId,
  referenceType,
  priority,
  isRead = false,
  link: linkOverride,
}) {
  const refType = referenceType || 'other';
  const link = linkOverride || (
    referenceId != null && referenceId !== ''
      ? `${refType}:${referenceId}`
      : null
  );

  return {
    user_id: userId,
    type: type || 'info',
    title,
    message,
    is_read: isRead,
    link,
    reference_id: referenceId != null ? String(referenceId) : null,
    reference_type: referenceId != null ? refType : null,
    priority: priority || 'medium',
    user_email: userEmail || null,
  };
}