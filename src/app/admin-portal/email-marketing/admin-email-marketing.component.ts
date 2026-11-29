import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminMarketingCampaignService } from '../services/admin-marketing-campaign.service';

@Component({
  selector: 'app-admin-email-marketing',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-email-marketing.component.html',
  styleUrl: './admin-email-marketing.component.scss',
})
export class AdminEmailMarketingComponent implements OnInit {
  enabled = signal(false);
  loading = signal(true);
  saving = signal(false);
  error = signal('');

  constructor(private readonly marketingCampaignService: AdminMarketingCampaignService) {}

  ngOnInit(): void {
    this.marketingCampaignService.getSettings().subscribe({
      next: response => {
        this.enabled.set(response.body?.enabled ?? false);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load email marketing settings. Marketing remains paused until its status can be confirmed.');
        this.loading.set(false);
      },
    });
  }

  updateEnabled(enabled: boolean): void {
    if (this.saving()) return;

    const previous = this.enabled();
    this.enabled.set(enabled);
    this.saving.set(true);
    this.error.set('');

    this.marketingCampaignService.updateSettings(enabled).subscribe({
      next: response => {
        this.enabled.set(response.body?.enabled ?? enabled);
        this.saving.set(false);
      },
      error: () => {
        this.enabled.set(previous);
        this.error.set('The setting could not be saved. No change was made.');
        this.saving.set(false);
      },
    });
  }
}
