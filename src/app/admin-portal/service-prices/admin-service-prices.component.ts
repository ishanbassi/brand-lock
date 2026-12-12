import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ServicePrice, ServicePricingService } from '../../shared/services/service-pricing.service';

@Component({
  selector: 'app-admin-service-prices',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-service-prices.component.html',
  styleUrl: './admin-service-prices.component.scss',
})
export class AdminServicePricesComponent implements OnInit {
  private readonly pricing = inject(ServicePricingService);
  readonly prices = signal<ServicePrice[]>([]);
  readonly loading = signal(true);
  readonly saving = signal<string | null>(null);
  readonly message = signal('');
  readonly error = signal('');
  amounts: Record<string, number | null> = {};

  ngOnInit(): void { this.load(); }
  load(): void {
    this.loading.set(true);
    this.pricing.adminList().subscribe({
      next: prices => { this.prices.set(prices); this.amounts = Object.fromEntries(prices.map(p => [p.code, p.amountInr])); this.loading.set(false); },
      error: () => { this.error.set('Could not load service prices.'); this.loading.set(false); },
    });
  }
  save(price: ServicePrice): void {
    const amount = this.amounts[price.code];
    if (amount == null || !Number.isInteger(amount) || amount < 1 || amount > 1000000) {
      this.error.set('Enter a whole-rupee price between ₹1 and ₹10,00,000.'); return;
    }
    this.error.set(''); this.message.set(''); this.saving.set(price.code);
    this.pricing.update(price.code, amount).subscribe({
      next: updated => { this.prices.update(prices => prices.map(p => p.code === updated.code ? updated : p)); this.amounts[updated.code] = updated.amountInr; this.saving.set(null); this.message.set(`${updated.name} price saved.`); },
      error: () => { this.saving.set(null); this.error.set('Could not save the price. Please try again.'); },
    });
  }
}
