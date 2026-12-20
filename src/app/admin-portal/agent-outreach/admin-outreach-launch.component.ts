import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AdminOutreachHistoryComponent } from './admin-outreach-history.component';
import { ApplicationConfigService } from '../../core/config/application-config.service';

interface CampaignStatus {
  completed: boolean;
  enabled: boolean;
  remaining: number;
  sent: number;
  needsReview: number;
  today: number;
  dailyLimit: number;
  notificationState: string;
}

@Component({
  standalone: true,
  imports: [RouterLink, AdminOutreachHistoryComponent],
  templateUrl: './admin-outreach-launch.component.html',
  styleUrl: './admin-outreach-launch.component.scss',
})
export class AdminOutreachLaunchComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly endpoint = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach');
  protected readonly campaign = signal<CampaignStatus | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  constructor() { this.refresh(); }

  protected refresh(): void {
    this.busy.set(true);
    this.error.set('');
    this.http.get<CampaignStatus>(`${this.endpoint}/status`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: status => { this.campaign.set(status); this.busy.set(false); },
      error: () => { this.error.set('Could not load campaign progress. Try refreshing.'); this.busy.set(false); },
    });
  }

  protected setEnabled(enabled: boolean): void {
    this.busy.set(true);
    this.error.set('');
    this.http.put<{ enabled: boolean }>(`${this.endpoint}/settings`, { enabled }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.campaign.update(status => status && { ...status, enabled: settings.enabled });
        this.busy.set(false);
      },
      error: () => {
        this.error.set('Could not save the sending setting. Refresh to confirm its current state.');
        this.busy.set(false);
      },
    });
  }

  protected setDailyLimit(dailyLimit: number): void {
    if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 2147483647) return;
    this.busy.set(true);
    this.error.set('');
    this.http.put<{ dailyLimit: number }>(`${this.endpoint}/settings`, { dailyLimit }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.campaign.update(status => status && { ...status, dailyLimit: settings.dailyLimit });
        this.busy.set(false);
      },
      error: () => {
        this.error.set('Could not save the daily limit. Refresh to confirm its current state.');
        this.busy.set(false);
      },
    });
  }
}
