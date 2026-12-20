import { SubscriptionPlan } from '../../models/billing.model';
import { agentStartingPlan } from './agent-starting-plan';

describe('agentStartingPlan', () => {
  const plan = (code: string, limit: number | null, interval: 'MONTHLY' | 'ANNUAL', amount: number): SubscriptionPlan => ({
    code, name: code, billingInterval: interval, amountPaise: amount, currency: 'INR',
    monthlyEquivalentPaise: interval === 'ANNUAL' ? amount / 12 : amount, sortOrder: 1,
    entitlements: { PORTFOLIO_SIZE: { allowed: true, limit, used: null } },
  });

  it('chooses the smallest paid portfolio and its annual option, independent of ordering', () => {
    const smallMonthly = plan('SMALL_MONTHLY', 100, 'MONTHLY', 120000);
    const smallAnnual = plan('SMALL_ANNUAL', 100, 'ANNUAL', 1200000);
    const large = plan('LARGE_ANNUAL', 250, 'ANNUAL', 600000);
    expect(agentStartingPlan([large, smallMonthly, smallAnnual])).toBe(smallAnnual);
    expect(agentStartingPlan([large, smallMonthly])).toBe(smallMonthly);
    smallAnnual.amountPaise = 1800000;
    smallAnnual.monthlyEquivalentPaise = 150000;
    expect(agentStartingPlan([smallAnnual])?.monthlyEquivalentPaise).toBe(150000);
  });

  it('ignores free plans and plans without a usable portfolio limit', () => {
    const free = plan('FREE', 10, 'MONTHLY', 0);
    const invalid = plan('INVALID', 10, 'MONTHLY', 100000);
    invalid.entitlements = {};
    expect(agentStartingPlan([free, invalid])).toBeNull();
    expect(agentStartingPlan([plan('UNLIMITED', null, 'MONTHLY', 100000)])?.code).toBe('UNLIMITED');
  });
});
