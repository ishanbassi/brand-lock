import { HttpContextToken } from '@angular/common/http';

/**
 * Keeps an entitlement denial from opening a checkout modal for background data.
 *
 * Screens use this only for optional Pro-only context that they load automatically. Explicit
 * actions keep the default so their 402 response still opens the upgrade prompt.
 */
export const SUPPRESS_ENTITLEMENT_PROMPT = new HttpContextToken<boolean>(() => false);
