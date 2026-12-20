import { SubscriptionPlan } from '../../models/billing.model';

/** Smallest public paid portfolio, preferring its annual price when available. */
export function agentStartingPlan(plans: readonly SubscriptionPlan[]): SubscriptionPlan | null {
  const eligible = plans.filter(plan => {
    const portfolio = plan.entitlements?.PORTFOLIO_SIZE;
    return plan.currency === 'INR' && plan.amountPaise > 0 && plan.monthlyEquivalentPaise > 0 &&
      (plan.billingInterval === 'ANNUAL' || plan.billingInterval === 'MONTHLY') && !!portfolio?.allowed &&
      (portfolio.limit === null || (typeof portfolio.limit === 'number' && portfolio.limit > 0));
  });
  const capacity = (plan: SubscriptionPlan) => plan.entitlements!.PORTFOLIO_SIZE!.limit ?? Infinity;
  return eligible.sort((a, b) => {
    const aCapacity = capacity(a);
    const bCapacity = capacity(b);
    if (aCapacity !== bCapacity) return aCapacity < bCapacity ? -1 : 1;
    if (a.billingInterval !== b.billingInterval) return a.billingInterval === 'ANNUAL' ? -1 : 1;
    return a.amountPaise - b.amountPaise;
  })[0] ?? null;
}
