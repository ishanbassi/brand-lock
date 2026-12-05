import { Component, EventEmitter, Input, OnInit, Output, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { BillingState, FEATURE_ORDER, SubscriptionPlan, describeFeature } from '../../../models/billing.model';

@Component({
  selector: 'app-agent-pricing-plans',
  standalone: true,
  templateUrl: './agent-pricing-plans.component.html',
  styleUrl: './agent-pricing-plans.component.scss',
})
export class AgentPricingPlansComponent implements OnInit {
  @Input() useOnboardingModal = false;
  @Input() billingMode = false;
  @Input() busy = false;
  @Input() liveMandate = false;
  @Input() set billingState(value: BillingState | null) { this.account.set(value); }
  @Input() set billingPlans(value: SubscriptionPlan[]) { this.plans.set(value); }
  @Input() set requiredMarks(value: number) { this.required.set(value); }
  @Input() set initialAnnual(value: boolean) { this.annualBilling.set(value); }
  @Output() readonly onboardingRequested = new EventEmitter<void>();
  @Output() readonly planSelected = new EventEmitter<SubscriptionPlan>();

  readonly annualBilling = signal(false);
  readonly account = signal<BillingState | null>(null);
  readonly required = signal(0);
  readonly tiers = [
    { id: 'solo', name: 'Solo', range: 'Up to 100 trademarks', limit: '100' },
    { id: 'growth', name: 'Growth', range: '101–250 trademarks', limit: '250' },
    { id: 'practice', name: 'Practice', range: '251–1,000 trademarks', limit: '1,000' },
    { id: 'firm', name: 'Firm', range: '1,001–5,000 trademarks', limit: '5,000' },
    { id: 'enterprise', name: 'Enterprise', range: '5,001 or more trademarks', limit: null },
  ] as const;
  readonly tierId = signal<string | null>(null);
  readonly plans = signal<SubscriptionPlan[]>([]);
  readonly pricingError = signal(false);
  readonly selectedTier = computed(() => {
    const account = this.account();
    const selected = this.tiers.find(tier => tier.id === this.tierId() && this.tierAvailable(tier.id));
    if (selected) return selected;
    if (this.billingMode && account && !this.required()) {
      const current = this.tiers.find(tier => account.effectivePlanCode.startsWith(tier.id.toUpperCase() + '_') && this.tierAvailable(tier.id));
      if (current) return current;
    }
    return this.tiers.find(tier => this.tierAvailable(tier.id)) ?? null;
  });
  readonly selectedPlan = computed(() => {
    const tier = this.selectedTier();
    return tier ? this.planForTier(tier.id) : undefined;
  });
  readonly selectedPrice = computed(() => {
    const plan = this.selectedPlan();
    return plan ? this.rupees(plan.monthlyEquivalentPaise) : null;
  });
  readonly currentFree = computed(() => {
    const account = this.account();
    return !!account && (account.effectivePlanCode === 'FREE' || account.freeUnlimitedAccess);
  });
  readonly selectedIsCurrent = computed(() => this.selectedPlan()?.code === this.account()?.effectivePlanCode);
  readonly legacyFeatures = computed(() => FEATURE_ORDER.filter(key => key !== 'PORTFOLIO_SIZE')
    .map(key => describeFeature(key, this.account()?.entitlements?.[key])).filter((line): line is string => !!line));

  constructor(private readonly router: Router, private readonly http: HttpClient) {}

  ngOnInit(): void {
    if (!this.billingMode) this.loadPlans();
  }

  planForTier(id: string): SubscriptionPlan | undefined {
    return this.plans().find(plan => plan.code === `${id.toUpperCase()}_${this.annualBilling() ? 'ANNUAL' : 'MONTHLY'}`);
  }

  tierAvailable(id: string): boolean {
    if (!this.billingMode) return true;
    const portfolio = this.planForTier(id)?.entitlements?.PORTFOLIO_SIZE;
    const account = this.account();
    return !!portfolio && !!account && (portfolio.limit === null || portfolio.limit >= Math.max(account.portfolioMarkCount, this.required()));
  }

  features(plan: SubscriptionPlan | null | undefined): string[] {
    return FEATURE_ORDER.map(key => describeFeature(key, plan?.entitlements?.[key])).filter((line): line is string => !!line);
  }

  private rupees(paise: number): string {
    return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }

  annualPrice(): string {
    return this.selectedPlan() ? this.rupees(this.selectedPlan()!.amountPaise) : '';
  }

  loadPlans(): void {
    this.pricingError.set(false);
    this.http.get<SubscriptionPlan[]>(`${environment.BaseApiUrl}api/agent-portal/public/plans`).subscribe({
      next: plans => this.plans.set(plans),
      error: () => this.pricingError.set(true),
    });
  }

  selectTier(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    if (this.tierAvailable(id)) this.tierId.set(id);
  }

  toggleBilling(): void {
    this.annualBilling.update(value => !value);
  }

  choosePlan(): void {
    const plan = this.selectedPlan();
    if (plan && this.selectedTier() && this.tierAvailable(this.selectedTier()!.id) && !this.selectedIsCurrent() && !this.busy) {
      this.planSelected.emit(plan);
    }
  }

  startOnboarding(): void {
    if (this.useOnboardingModal) {
      this.onboardingRequested.emit();
      return;
    }
    void this.router.navigate(['/create-agent-account']);
  }
}
