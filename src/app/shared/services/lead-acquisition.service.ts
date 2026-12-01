import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { LocalStorageService } from './local-storage.service';

export interface LeadAcquisition {
  source: string;
  referrerDomain?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPage?: string;
  signupPage?: string;
  capturedAt: number;
}

const STORAGE_KEY = 'tm_lead_acquisition';
const ATTRIBUTION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const KNOWN_SOURCES: ReadonlyArray<[string, string]> = [
  ['chatgpt.com', 'ChatGPT'],
  ['chat.openai.com', 'ChatGPT'],
  ['perplexity.ai', 'Perplexity'],
  ['claude.ai', 'Claude'],
  ['gemini.google.com', 'Gemini'],
  ['copilot.microsoft.com', 'Microsoft Copilot'],
  ['you.com', 'You.com'],
  ['phind.com', 'Phind'],
  ['poe.com', 'Poe'],
  ['grok.com', 'Grok'],
  ['google.', 'Google Search'],
  ['bing.com', 'Bing Search'],
  ['duckduckgo.com', 'DuckDuckGo'],
  ['search.yahoo.', 'Yahoo Search'],
  ['linkedin.com', 'LinkedIn'],
  ['facebook.com', 'Facebook'],
  ['instagram.com', 'Instagram'],
  ['twitter.com', 'X'],
  ['x.com', 'X'],
];

/**
 * Persists the channel that brought a visitor to the site so a later form
 * submission can be attributed even after the visitor has navigated the SPA.
 * Only a hostname is retained for referrals — never the referring page URL.
 */
@Injectable({ providedIn: 'root' })
export class LeadAcquisitionService {
  private lastCapturedUrl = '';
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly localStorageService = inject(LocalStorageService);

  capture(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const url = new URL(window.location.href);
    if (this.lastCapturedUrl === url.href) return;
    const firstCapture = !this.lastCapturedUrl;
    this.lastCapturedUrl = url.href;
    const utmSource = this.utmParam(url, 'utm_source');
    const utmMedium = this.utmParam(url, 'utm_medium');
    const utmCampaign = this.utmParam(url, 'utm_campaign');
    const utmContent = this.utmParam(url, 'utm_content');
    const utmTerm = this.utmParam(url, 'utm_term');
    const hasUtm = Boolean(utmSource || utmMedium || utmCampaign || utmContent || utmTerm);
    const referrerDomain = firstCapture ? this.referrerDomain() : null;
    const source = utmSource
      ? this.sourceFor(utmSource, 'Campaign')
      : referrerDomain
        ? this.sourceFor(referrerDomain, 'Referral')
        : hasUtm
          ? 'Campaign'
        : 'Direct';
    const existing = this.getActive();

    // An internal/direct navigation must not erase a meaningful source already
    // captured for this visitor. A fresh campaign or external referral wins.
    if (!hasUtm && !referrerDomain && existing) return;

    const acquisition: LeadAcquisition = {
      source,
      referrerDomain: referrerDomain ?? undefined,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      utmTerm,
      landingPage: (url.origin + url.pathname).slice(0, 255),
      capturedAt: Date.now(),
    };
    this.localStorageService.setObject(STORAGE_KEY, acquisition);
    if (/(^|\.)trademarx\.in$/i.test(url.hostname)) {
      this.document.cookie = `${STORAGE_KEY}=${encodeURIComponent(JSON.stringify(acquisition))}; Max-Age=2592000; Domain=trademarx.in; Path=/; SameSite=Lax; Secure`;
    }
  }

  getActive(): LeadAcquisition | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    let local: LeadAcquisition | null = null;
    let shared: LeadAcquisition | null = null;
    try { local = this.localStorageService.getObject(STORAGE_KEY) as LeadAcquisition | null; } catch { /* Unavailable storage. */ }
    try {
      const value = this.document.cookie.split('; ').find(item => item.startsWith(`${STORAGE_KEY}=`))?.slice(STORAGE_KEY.length + 1);
      if (value) shared = JSON.parse(decodeURIComponent(value)) as LeadAcquisition;
    } catch { /* Ignore invalid cookies. */ }
    const acquisition = (shared?.capturedAt ?? 0) > (local?.capturedAt ?? 0) ? shared : local;
    if (!acquisition || !Number.isFinite(acquisition.capturedAt) || Date.now() - acquisition.capturedAt > ATTRIBUTION_WINDOW_MS || acquisition.capturedAt > Date.now()) return null;
    return acquisition;
  }

  forAgentSignup(): LeadAcquisition | null {
    const acquisition = this.getActive();
    if (!acquisition || !isPlatformBrowser(this.platformId)) return acquisition;
    return { ...acquisition, signupPage: (window.location.origin + window.location.pathname).slice(0, 255) };
  }

  private referrerDomain(): string | null {
    const referrer = this.document.referrer;
    if (!referrer) return null;

    try {
      const domain = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
      const current = window.location.hostname.toLowerCase().replace(/^www\./, '');
      const sameSite = /(^|\.)trademarx\.in$/.test(domain) && /(^|\.)trademarx\.in$/.test(current);
      return domain && domain !== current && !sameSite ? domain : null;
    } catch {
      return null;
    }
  }

  private sourceFor(value: string, unknownPrefix: 'Campaign' | 'Referral'): string {
    const normalized = value.toLowerCase().replace(/^www\./, '');
    return (
      KNOWN_SOURCES.find(([domain]) => normalized === domain || normalized.endsWith(`.${domain}`) || normalized.includes(domain))?.[1]
      ?? `${unknownPrefix}: ${value}`
    ).slice(0, 100);
  }

  private utmParam(url: URL, parameter: string): string | undefined {
    const value = url.searchParams.get(parameter)?.trim();
    return value ? value.slice(0, 255) : undefined;
  }
}
