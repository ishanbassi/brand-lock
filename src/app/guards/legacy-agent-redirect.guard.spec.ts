import { UrlSegment } from '@angular/router';
import { legacyAgentMatcher } from './legacy-agent-redirect.guard';

describe('legacyAgentMatcher', () => {
  it('matches legacy agent paths including nested paths', () => {
    const segments = [new UrlSegment('agent-portal', {}), new UrlSegment('portfolio', {}), new UrlSegment('42', {})];
    expect(legacyAgentMatcher(segments, null!, null!)?.consumed).toEqual(segments);
    expect(legacyAgentMatcher([new UrlSegment('agent-home', {})], null!, null!)).not.toBeNull();
    expect(legacyAgentMatcher([new UrlSegment('forgot-password', {})], null!, null!)).not.toBeNull();
  });

  it('leaves the main-site agent profile and other routes alone', () => {
    expect(legacyAgentMatcher([new UrlSegment('agent', {}), new UrlSegment('123', {})], null!, null!)).toBeNull();
    expect(legacyAgentMatcher([new UrlSegment('agent-homepage', {})], null!, null!)).toBeNull();
    expect(legacyAgentMatcher([], null!, null!)).toBeNull();
  });
});
