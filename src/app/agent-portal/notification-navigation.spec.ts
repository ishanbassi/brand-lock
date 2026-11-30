import { normalizeNotificationActionUrl } from './notification-navigation';

describe('normalizeNotificationActionUrl', () => {
  it('sends legacy hearing notices to the hearing docket', () => {
    expect(normalizeNotificationActionUrl('/agent-portal/deadlines')).toBe('/agent-portal/deadlines/hearings');
  });

  it('preserves a legacy notice query string', () => {
    expect(normalizeNotificationActionUrl('/agent-portal/deadlines?source=notification')).toBe(
      '/agent-portal/deadlines/hearings?source=notification'
    );
  });

  it('does not alter active notification targets', () => {
    expect(normalizeNotificationActionUrl('/agent-portal/portfolio/42')).toBe('/agent-portal/portfolio/42');
  });
});
