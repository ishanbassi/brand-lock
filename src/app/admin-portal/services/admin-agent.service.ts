import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApplicationConfigService } from '../../core/config/application-config.service';
import { createRequestOption } from '../../core/request/request-util';
import { IAdminAgent } from '../shared/admin-agent.model';

export interface AgentActivitySummary { agentId: number; lastActive: string | null; lastSignIn: string | null; activeDays30: number; }
export interface AgentActivityDetail { events: { eventType: string; occurredAt: string }[]; usage: { feature: string; periodKey: string; usedCount: number; updatedAt: string }[]; }
export interface PortfolioOverage { agentId: number; name: string | null; firm: string | null; email: string | null; phone: string | null; plan: string | null; planLimit: number; marks: number; total: number; }

/** Admin agent approval queue data access. ROLE_ADMIN-gated /api/admin/agents. */
@Injectable({ providedIn: 'root' })
export class AdminAgentService {
  private readonly http = inject(HttpClient);
  private readonly applicationConfigService = inject(ApplicationConfigService);

  private readonly resourceUrl = this.applicationConfigService.getEndpointFor('api/admin/agents');
  private readonly activityUrl = this.applicationConfigService.getEndpointFor('api/admin/agent-activity');

  activitySummary(): Observable<{ agents: AgentActivitySummary[]; totals: { active7: number; active30: number }; features: { eventType: string; agentCount: number }[] }> {
    return this.http.get<{ agents: AgentActivitySummary[]; totals: { active7: number; active30: number }; features: { eventType: string; agentCount: number }[] }>(`${this.activityUrl}/summary`);
  }

  portfolioOverages(page: number): Observable<PortfolioOverage[]> {
    return this.http.get<PortfolioOverage[]>(`${this.resourceUrl}/portfolio-overages`, { params: { page, size: 25 } });
  }

  activityDetail(id: number): Observable<AgentActivityDetail> {
    return this.http.get<AgentActivityDetail>(`${this.activityUrl}/${id}`);
  }

  query(req?: any): Observable<HttpResponse<IAdminAgent[]>> {
    const options = createRequestOption(req);
    return this.http.get<IAdminAgent[]>(this.resourceUrl, { params: options, observe: 'response' });
  }

  /** Approve / suspend / reset an agent. status is an AgentProfileStatus value. */
  setStatus(id: number, status: string): Observable<HttpResponse<IAdminAgent>> {
    const params = new HttpParams().set('status', status);
    return this.http.patch<IAdminAgent>(`${this.resourceUrl}/${id}/status`, null, { params, observe: 'response' });
  }

  openSupportSession(id: number): Observable<{ code: string }> {
    return this.http.post<{ code: string }>(`${this.resourceUrl}/${id}/support-session`, {});
  }
}
