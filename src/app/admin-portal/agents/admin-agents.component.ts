import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { AdminAgentService, AgentActivitySummary, AgentActivityDetail, PortfolioOverage } from '../services/admin-agent.service';
import { HostContextService } from '../../shared/services/host-context.service';
import { environment } from '../../../environments/environment';
import {
  AGENT_STATUS_OPTIONS,
  IAdminAgent,
  agentStatusBadgeClass,
  agentStatusLabel,
} from '../shared/admin-agent.model';

@Component({
  selector: 'app-admin-agents',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-agents.component.html',
  styleUrl: './admin-agents.component.scss',
})
export class AdminAgentsComponent implements OnInit {
  private readonly adminAgentService = inject(AdminAgentService);
  private readonly toast = inject(ToastrService);
  private readonly hostContext = inject(HostContextService);

  agents = signal<IAdminAgent[]>([]);
  loading = signal(true);
  error = signal('');
  savingId = signal<number | null>(null);
  supportId = signal<number | null>(null);
  activity = signal<Record<number, AgentActivitySummary>>({});
  activityTotals = signal<{ active7: number; active30: number } | null>(null);
  popularFeatures = signal<{ eventType: string; agentCount: number }[]>([]);
  activityError = signal('');
  selectedAgent = signal<IAdminAgent | null>(null);
  activityDetail = signal<AgentActivityDetail | null>(null);
  detailLoading = signal(false);
  overages = signal<PortfolioOverage[]>([]);
  overagePage = signal(0);
  overageTotal = signal(0);
  overageLoading = signal(false);
  overageError = signal('');

  // New accounts are approved automatically, so show all statuses by default.
  statusFilter = '';
  activityFilter = '';

  // Pagination
  page = signal(0);
  readonly pageSize = 20;
  totalItems = signal(0);

  readonly statusOptions = AGENT_STATUS_OPTIONS;
  readonly badgeClass = agentStatusBadgeClass;
  readonly statusLabel = agentStatusLabel;

  ngOnInit(): void {
    this.load();
    this.adminAgentService.activitySummary().subscribe({
      next: result => {
        this.activity.set(Object.fromEntries(result.agents.map(item => [item.agentId, item])));
        this.activityTotals.set(result.totals);
        this.popularFeatures.set(result.features);
      },
      error: () => this.activityError.set('Could not load activity. Refresh the page to try again.'),
    });
  }

  loadOverages(page = 0): void {
    this.overageLoading.set(true);
    this.overageError.set('');
    this.adminAgentService.portfolioOverages(page).subscribe({
      next: rows => {
        if (page > 0 && !rows.length) { this.loadOverages(page - 1); return; }
        this.overagePage.set(page);
        this.overages.set(rows);
        this.overageTotal.set(rows[0]?.total ?? 0);
        this.overageLoading.set(false);
      },
      error: () => { this.overageError.set('Could not load portfolios above plan size.'); this.overageLoading.set(false); },
    });
  }

  showActivity(agent: IAdminAgent): void {
    if (this.selectedAgent()?.id === agent.id) { this.selectedAgent.set(null); return; }
    this.selectedAgent.set(agent);
    this.activityDetail.set(null);
    this.activityError.set('');
    this.detailLoading.set(true);
    this.adminAgentService.activityDetail(agent.id).subscribe({
      next: data => { if (this.selectedAgent()?.id === agent.id) { this.activityDetail.set(data); this.detailLoading.set(false); } },
      error: () => { if (this.selectedAgent()?.id === agent.id) { this.activityError.set('Could not load this activity. Try again.'); this.detailLoading.set(false); } },
    });
  }

  eventLabel(event: string): string {
    const labels: Record<string, string> = { SIGN_IN: 'Signed in', DASHBOARD: 'Viewed dashboard', PORTFOLIO: 'Viewed portfolio', JOURNAL_WATCH: 'Viewed journal watch', NEW_FILINGS: 'Viewed new filings', DEADLINES: 'Viewed deadlines', SEARCH_REPORT: 'Viewed search reports', DOCUMENTS: 'Viewed documents', BILLING: 'Viewed billing', PROFILE: 'Viewed profile', OTHER: 'Viewed portal', EXPORT: 'Exported a report', REPORT_GENERATED: 'Generated a search report', WATCH_STARTED: 'Started a watch', PORTFOLIO_CHANGED: 'Changed portfolio' };
    return labels[event] ?? event.replaceAll('_', ' ');
  }

  load(): void {
    this.loading.set(true);
    const req: any = {
      page: this.page(),
      size: this.pageSize,
      sort: 'createdDate,desc',
    };
    if (this.statusFilter) req['status'] = this.statusFilter;
    if (this.activityFilter) req['activity'] = this.activityFilter;

    this.adminAgentService.query(req).subscribe({
      next: res => {
        this.agents.set(res.body ?? []);
        this.totalItems.set(Number(res.headers.get('X-Total-Count')) || 0);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load agents.');
        this.loading.set(false);
      },
    });
  }

  onFilterChange(): void {
    this.page.set(0);
    this.load();
  }

  setStatus(agent: IAdminAgent, status: string): void {
    this.savingId.set(agent.id);
    this.adminAgentService.setStatus(agent.id, status).subscribe({
      next: () => {
        this.savingId.set(null);
        this.toast.success(`Agent ${this.statusLabel(status).toLowerCase()}`);
        this.load();
      },
      error: () => {
        this.savingId.set(null);
        this.toast.error('Failed to update agent');
      },
    });
  }

  openAgent(agent: IAdminAgent): void {
    this.supportId.set(agent.id);
    this.adminAgentService.openSupportSession(agent.id).subscribe({
      next: ({ code }) => {
        const path = '/support-session#' + encodeURIComponent(code);
        const local = !environment.production && ['localhost', '127.0.0.1'].includes(window.location.hostname);
        window.location.assign(local ? `http://localhost:4201${path}` : this.hostContext.urlOnAgentHost(path));
      },
      error: () => { this.supportId.set(null); this.toast.error('Could not open this agent account.'); },
    });
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalItems() / this.pageSize));
  }

  prevPage(): void {
    if (this.page() > 0) {
      this.page.update(p => p - 1);
      this.load();
    }
  }

  nextPage(): void {
    if (this.page() < this.totalPages - 1) {
      this.page.update(p => p + 1);
      this.load();
    }
  }
}
