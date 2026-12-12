import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApplicationConfigService } from '../../core/config/application-config.service';
import { RazorPayOrderResponse } from '../../../models/razorpay-order-response.model';

export interface StatusWatchCheckout { orderId: string; amount: number; currency: string; keyId: string; }

export interface IStatusWatchResult {
  status: 'CONFIRMATION_SENT' | 'ALREADY_CONFIRMED' | 'CONFIRMED' | 'UNSUBSCRIBED';
  trademarkName?: string | null;
  trademarkStatus?: string | null;
}

@Injectable({ providedIn: 'root' })
export class StatusWatchService {
  protected readonly http = inject(HttpClient);
  protected readonly applicationConfigService = inject(ApplicationConfigService);

  protected resourceUrl = this.applicationConfigService.getEndpointFor('api/extended/status-watch');

  createOrder(trademarkId: number, email: string, amountInr: number): Observable<StatusWatchCheckout> {
    return this.http.post<StatusWatchCheckout>(`${this.resourceUrl}/orders`, { trademarkId, email, amountInr });
  }

  verifyPayment(response: RazorPayOrderResponse): Observable<void> {
    return this.http.post<void>(`${this.resourceUrl}/verify`, response);
  }

  subscribe(trademarkId: number, email: string): Observable<HttpResponse<IStatusWatchResult>> {
    return this.http.post<IStatusWatchResult>(this.resourceUrl, { trademarkId, email }, { observe: 'response' });
  }

  confirm(key: string): Observable<HttpResponse<IStatusWatchResult>> {
    return this.http.get<IStatusWatchResult>(`${this.resourceUrl}/confirm`, { params: { key }, observe: 'response' });
  }

  unsubscribe(key: string): Observable<HttpResponse<IStatusWatchResult>> {
    return this.http.get<IStatusWatchResult>(`${this.resourceUrl}/unsubscribe`, { params: { key }, observe: 'response' });
  }
}
