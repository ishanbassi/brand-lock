import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApplicationConfigService } from '../../core/config/application-config.service';

export interface ServicePrice { code: string; name: string; amountInr: number; }

@Injectable({ providedIn: 'root' })
export class ServicePricingService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApplicationConfigService);
  list() { return this.http.get<ServicePrice[]>(this.config.getEndpointFor('api/service-prices')); }
  adminList() { return this.http.get<ServicePrice[]>(this.config.getEndpointFor('api/admin/service-prices')); }
  update(code: string, amountInr: number) {
    return this.http.put<ServicePrice>(this.config.getEndpointFor(`api/admin/service-prices/${encodeURIComponent(code)}`), { amountInr });
  }
}
