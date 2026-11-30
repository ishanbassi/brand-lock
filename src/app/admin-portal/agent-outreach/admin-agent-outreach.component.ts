import { CommonModule } from '@angular/common';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApplicationConfigService } from '../../core/config/application-config.service';

interface Recipient { id: number; fullName: string | null; companyName: string | null; email: string; agentCode: string | null; userId: number | null; }
interface SendResult { sent: number[]; failed: { id: number; reason: string }[]; }
interface OutreachHistory { agentId: number; agentName: string | null; email: string; status: string; createdAt: string; acceptedAt: string | null; firstOpenedAt: string | null; lastOpenedAt: string | null; }

@Component({
  selector: 'app-admin-agent-outreach',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-agent-outreach.component.html',
  styleUrl: './admin-agent-outreach.component.scss',
})
export class AdminAgentOutreachComponent {
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly url = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach');
  readonly maxRecipients = 25;
  readonly pageSize = 20;
  agents = signal<Recipient[]>([]);
  selected = signal<Map<number, Recipient>>(new Map());
  loading = signal(false);
  sending = signal(false);
  error = signal('');
  result = signal('');
  page = signal(0);
  total = signal(0);
  search = '';
  appliedSearch = '';
  preview = signal<SafeResourceUrl | null>(null);
  history = signal<OutreachHistory[]>([]);
  historyPage = signal(0);
  historyTotal = signal(0);
  historyLoading = signal(false);
  historyError = signal('');

  constructor() { this.load(); this.loadHistory(); }

  loadHistory(): void {
    this.historyLoading.set(true);
    this.historyError.set('');
    this.http.get<{ items: OutreachHistory[]; total: number }>(`${this.url}/history`, { params: { page: this.historyPage() } }).subscribe({
      next: response => { this.history.set(response.items); this.historyTotal.set(response.total); this.historyLoading.set(false); },
      error: () => { this.historyError.set('Could not load send history. Please try again.'); this.historyLoading.set(false); },
    });
  }
  changeHistoryPage(delta: number): void { this.historyPage.update(p => p + delta); this.loadHistory(); }
  statusLabel(item: OutreachHistory): string {
    if (item.firstOpenedAt) return 'Image loaded';
    if (item.status === 'ACCEPTED') return 'Accepted by mail server';
    if (item.status === 'FAILED') return 'Not sent';
    return 'Delivery status unknown';
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.http.get<Recipient[]>(`${this.url}/agents`, {
      params: { page: this.page(), size: this.pageSize, sort: 'id,asc', search: this.appliedSearch }, observe: 'response',
    }).subscribe({
      next: (response: HttpResponse<Recipient[]>) => {
        this.agents.set(response.body ?? []);
        this.total.set(Number(response.headers.get('X-Total-Count')) || 0);
        this.loading.set(false);
      },
      error: () => { this.error.set('Could not load agents. Please try again.'); this.loading.set(false); },
    });
  }

  searchAgents(): void { this.appliedSearch = this.search.trim(); this.page.set(0); this.load(); }
  changePage(delta: number): void { this.page.update(p => p + delta); this.load(); }
  toggle(agent: Recipient, checked: boolean): void {
    this.selected.update(current => {
      const next = new Map(current);
      if (checked && next.size < this.maxRecipients) next.set(agent.id, agent);
      if (!checked) next.delete(agent.id);
      return next;
    });
  }
  clear(): void { this.selected.set(new Map()); this.result.set(''); }
  showPreview(): void {
    if (this.preview()) { this.preview.set(null); return; }
    this.http.get(`${this.url}/preview`, { responseType: 'text' }).subscribe({
      next: html => this.preview.set(this.sanitizer.bypassSecurityTrustResourceUrl('data:text/html;charset=utf-8,' + encodeURIComponent(html))),
      error: () => this.error.set('Could not load the email preview.'),
    });
  }
  send(): void {
    const recipients = [...this.selected().values()];
    if (!recipients.length || this.sending()) return;
    if (!window.confirm(`Send the fixed outreach email to ${recipients.length} selected agent(s)?`)) return;
    this.sending.set(true);
    this.error.set('');
    this.result.set('');
    this.http.post<SendResult>(`${this.url}/send`, { agentIds: recipients.map(a => a.id) }).subscribe({
      next: response => {
        const sent = new Set(response.sent);
        this.selected.update(current => new Map([...current].filter(([id]) => !sent.has(id))));
        const failures = response.failed.map(f => `${recipients.find(a => a.id === f.id)?.email ?? f.id}: ${f.reason}`).join('; ');
        this.result.set(`${response.sent.length} message(s) accepted by the mail server.${failures ? ' Needs review: ' + failures : ''}`);
        this.sending.set(false);
        this.historyPage.set(0);
        this.loadHistory();
      },
      error: () => {
        this.error.set('The request failed or its result is unknown. Check the mail server before retrying to avoid duplicate emails.');
        this.sending.set(false);
        this.historyPage.set(0);
        this.loadHistory();
      },
    });
  }
}
