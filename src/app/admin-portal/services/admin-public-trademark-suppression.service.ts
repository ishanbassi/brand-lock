import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApplicationConfigService } from '../../core/config/application-config.service';
import { NewPublicProfileSuppression } from './admin-public-profile-suppression.service';

export interface IPublicTrademarkSuppression {
  id: number;
  url: string;
  applicationNo: number;
  reason: string | null;
  caseReference: string | null;
  createdAt: string;
  createdBy: string;
}

/** ROLE_ADMIN access to public trademark detail-page removal controls. */
@Injectable({ providedIn: 'root' })
export class AdminPublicTrademarkSuppressionService {
  private readonly http = inject(HttpClient);
  private readonly applicationConfigService = inject(ApplicationConfigService);
  private readonly resourceUrl = this.applicationConfigService.getEndpointFor('api/admin/public-trademark-suppressions');

  list(): Observable<IPublicTrademarkSuppression[]> {
    return this.http.get<IPublicTrademarkSuppression[]>(this.resourceUrl);
  }

  suppress(request: NewPublicProfileSuppression): Observable<IPublicTrademarkSuppression> {
    return this.http.post<IPublicTrademarkSuppression>(this.resourceUrl, request);
  }

  restore(id: number): Observable<void> {
    return this.http.delete<void>(`${this.resourceUrl}/${id}`);
  }
}
