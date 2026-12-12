import { CommonModule } from '@angular/common';
import { Component, Input, NgZone, OnChanges, OnInit, SimpleChanges } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ITrademark } from '../../models/trademark.model';
import { RazorPayOrderResponse } from '../../models/razorpay-order-response.model';
import { StatusWatchService } from '../shared/services/status-watch.service';
import { ScriptLoaderService } from '../shared/services/script-loader.service';
import { WindowRefService } from '../shared/services/window-ref.service';
import { ServicePricingService } from '../shared/services/service-pricing.service';

@Component({
  selector: 'app-status-watch-signup',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './status-watch-signup.component.html',
  styleUrl: './status-watch-signup.component.scss',
})
export class StatusWatchSignupComponent implements OnChanges, OnInit {
  @Input() trademark?: ITrademark | null;
  submitted = false;
  isSubmitting = false;
  errorMessage: string | null = null;
  price: number | null = null;
  form = new FormGroup({ email: new FormControl('', [Validators.required, Validators.email]) });

  constructor(private readonly statusWatchService: StatusWatchService, private readonly scripts: ScriptLoaderService,
    private readonly win: WindowRefService, private readonly zone: NgZone, private readonly pricing: ServicePricingService) {}

  ngOnInit(): void { this.loadPrice(); }
  private loadPrice(): void {
    this.pricing.list().subscribe({
      next: prices => { this.price = prices.find(p => p.code === 'STATUS_WATCH')?.amountInr ?? null; },
      error: () => { this.price = null; this.errorMessage = 'Could not load the alert price. Please refresh the page.'; },
    });
  }

  ngOnChanges(_: SimpleChanges): void {
    this.submitted = false;
    this.errorMessage = null;
    this.form.reset();
  }

  async submit(): Promise<void> {
    if (!this.trademark?.id || this.isSubmitting || this.price === null) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.isSubmitting = true;
    this.errorMessage = null;
    try {
      await this.scripts.load('https://checkout.razorpay.com/v1/checkout.js');
      const email = this.form.controls.email.value!.trim();
      const order = await firstValueFrom(this.statusWatchService.createOrder(this.trademark.id, email, this.price));
      const Razorpay = this.win.nativeWindow.Razorpay;
      if (!Razorpay) throw new Error('Checkout unavailable');
      new Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: 'Trademarx', description: 'Lifetime trademark status alerts',
        image: '/assets/images/trademarx.svg', prefill: { email }, theme: { color: '#001F4D' },
        modal: { ondismiss: () => this.zone.run(() => { this.isSubmitting = false; }) },
        handler: (response: RazorPayOrderResponse) => this.zone.run(() => {
          this.statusWatchService.verifyPayment(response).subscribe({
            next: () => { this.submitted = true; this.isSubmitting = false; },
            error: () => { this.errorMessage = 'We could not verify your payment. If money was deducted, please contact support with your payment ID.'; this.isSubmitting = false; },
          });
        }),
      }).open();
    } catch (error: any) {
      this.errorMessage = error?.status === 409 ? 'The price may have changed or this email already has active alerts. Please check and try again.' : 'Could not start checkout. Please try again.';
      if (error?.status === 409) this.loadPrice();
      this.isSubmitting = false;
    }
  }
}
