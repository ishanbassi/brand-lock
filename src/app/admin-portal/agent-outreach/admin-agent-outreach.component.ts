import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApplicationConfigService } from '../../core/config/application-config.service';
import { AdminOutreachUpdatesComponent } from './admin-outreach-updates.component';

interface CampaignStatus { completed: boolean; enabled: boolean; remaining: number; sent: number; needsReview: number; today: number; notificationState: string; }
interface OutreachHistory {
  agentId: number;
  agentName: string | null;
  email: string;
  status: string;
  createdAt: string;
  acceptedAt: string | null;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
  digestSubject: string | null;
  digestPreviewedAt: string | null;
}

@Component({
  selector: 'app-admin-agent-outreach', standalone: true, imports: [CommonModule, AdminOutreachUpdatesComponent],
  templateUrl: './admin-agent-outreach.component.html', styleUrl: './admin-agent-outreach.component.scss',
})
export class AdminAgentOutreachComponent {
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly url = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach');
  private campaignRevision = 0;
  readonly pageSize = 20;
  campaign = signal<CampaignStatus | null>(null);
  campaignError = signal('');
  savingCampaign = signal(false);
  error = signal('');
  preview = signal<SafeResourceUrl | null>(null);
  history = signal<OutreachHistory[]>([]);
  historyPage = signal(0);
  historyTotal = signal(0);
  historyLoading = signal(false);
  historyError = signal('');

  constructor() { this.refresh(); }
  refresh(): void {
    if (this.savingCampaign()) return;
    this.campaignError.set('');
    const revision = this.campaignRevision;
    this.http.get<CampaignStatus>(`${this.url}/status`).subscribe({
      next: status => { if (revision === this.campaignRevision) this.campaign.set(status); },
      error: () => this.campaignError.set('Could not load campaign progress. Try refreshing.'),
    });
    this.loadHistory();
  }
  setCampaignEnabled(input: HTMLInputElement): void {
    const enabled = input.checked;
    input.checked = this.campaign()?.enabled ?? false;
    if (this.savingCampaign()) return;
    this.campaignRevision++;
    this.savingCampaign.set(true);
    this.campaignError.set('');
    this.http.put<{ enabled: boolean }>(`${this.url}/settings`, { enabled }).subscribe({
      next: settings => {
        this.campaign.update(status => status ? { ...status, enabled: settings.enabled } : status);
        this.savingCampaign.set(false);
      },
      error: () => {
        this.campaignError.set('Could not save the campaign setting. Refresh to confirm its current state.');
        this.savingCampaign.set(false);
      },
    });
  }
  loadHistory(): void {
    this.historyLoading.set(true); this.historyError.set('');
    this.http.get<{ items: OutreachHistory[]; total: number }>(`${this.url}/history`, { params: { page: this.historyPage() } }).subscribe({
      next: response => { this.history.set(response.items); this.historyTotal.set(response.total); this.historyLoading.set(false); },
      error: () => { this.historyError.set('Could not load send history. Try refreshing.'); this.historyLoading.set(false); },
    });
  }
  changeHistoryPage(delta: number): void { this.historyPage.update(p => p + delta); this.loadHistory(); }
  statusLabel(item: OutreachHistory): string {
    if (item.firstOpenedAt) return 'Image loaded';
    if (item.status === 'ACCEPTED') return 'Accepted by mail server';
    if (item.status === 'FAILED') return 'Not sent — review';
    return 'Delivery unknown — review';
  }
  showPreview(): void {
    if (this.preview()) { this.preview.set(null); return; }
    this.error.set('');
    this.http.get(`${this.url}/preview`, { responseType: 'text' }).subscribe({
      next: html => this.preview.set(this.sanitizer.bypassSecurityTrustResourceUrl('data:text/html;charset=utf-8,' + encodeURIComponent(html))),
      error: () => this.error.set('Could not load the email preview. Try again.'),
    });
  }
}
