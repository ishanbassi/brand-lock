import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApplicationConfigService } from '../../core/config/application-config.service';

export interface IMarketingCampaignSettings {
  enabled: boolean;
}

/** Role-gated controls for outbound lead-marketing email. */
@Injectable({ providedIn: 'root' })
export class AdminMarketingCampaignService {
  private readonly http = inject(HttpClient);
  private readonly applicationConfigService = inject(ApplicationConfigService);
  private readonly resourceUrl = this.applicationConfigService.getEndpointFor('api/admin/marketing-campaign');

  getSettings(): Observable<HttpResponse<IMarketingCampaignSettings>> {
    return this.http.get<IMarketingCampaignSettings>(this.resourceUrl, { observe: 'response' });
  }

  updateSettings(enabled: boolean): Observable<HttpResponse<IMarketingCampaignSettings>> {
    return this.http.put<IMarketingCampaignSettings>(this.resourceUrl, { enabled }, { observe: 'response' });
  }
}
