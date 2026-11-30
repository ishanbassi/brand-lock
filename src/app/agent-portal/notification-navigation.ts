/**
 * Makes historic notification targets safe to follow after a portal route moves.
 *
 * Notifications are persisted, so fixing the notifier only corrects future rows. Keep this
 * normalization at the navigation boundary until the old deadline landing route has aged out.
 */
const LEGACY_DEADLINE_URL = '/agent-portal/deadlines';
const HEARINGS_URL = '/agent-portal/deadlines/hearings';

export function normalizeNotificationActionUrl(actionUrl: string): string {
  const [path, query] = actionUrl.split('?', 2);
  if (path !== LEGACY_DEADLINE_URL) return actionUrl;

  return query ? `${HEARINGS_URL}?${query}` : HEARINGS_URL;
}
