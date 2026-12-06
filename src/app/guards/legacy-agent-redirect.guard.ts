import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject } from '@angular/core';
import { CanActivateFn, UrlMatcher } from '@angular/router';

const LEGACY_AGENT_PATHS = new Set(['agent-home', 'agent-portal', 'agent-login', 'create-agent-account', 'forgot-password']);

@Component({ standalone: true, template: '' })
export class LegacyAgentRedirectComponent {}

export const legacyAgentMatcher: UrlMatcher = segments =>
  segments.length && LEGACY_AGENT_PATHS.has(segments[0].path) ? { consumed: segments } : null;

export const legacyAgentRedirect: CanActivateFn = (_route, state) => {
  if (isPlatformBrowser(inject(PLATFORM_ID))) {
    window.location.assign(`https://agent.trademarx.in${state.url}`);
  }
  return false;
};
