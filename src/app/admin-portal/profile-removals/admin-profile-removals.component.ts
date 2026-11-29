import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AdminPublicProfileSuppressionService,
  IPublicProfileSuppression,
  NewPublicProfileSuppression,
} from '../services/admin-public-profile-suppression.service';
import {
  AdminPublicTrademarkSuppressionService,
  IPublicTrademarkSuppression,
} from '../services/admin-public-trademark-suppression.service';

type RemovalForm = {
  url: string;
  reason: string;
  caseReference: string;
};

function emptyForm(): RemovalForm {
  return { url: '', reason: '', caseReference: '' };
}

type RemovalTarget = 'profile' | 'trademark';
type PublicRemoval = (IPublicProfileSuppression | IPublicTrademarkSuppression) & { target: RemovalTarget };

/**
 * A narrow operational control for honouring a public-profile removal request.
 * The registry row remains intact; only the address-scoped public portfolio is suppressed.
 */
@Component({
  selector: 'app-admin-profile-removals',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-profile-removals.component.html',
  styleUrl: './admin-profile-removals.component.scss',
})
export class AdminProfileRemovalsComponent implements OnInit {
  private readonly suppressionService = inject(AdminPublicProfileSuppressionService);
  private readonly trademarkSuppressionService = inject(AdminPublicTrademarkSuppressionService);

  suppressions = signal<PublicRemoval[]>([]);
  loading = signal(true);
  saving = signal(false);
  restoringId = signal<number | null>(null);
  error = signal('');
  success = signal('');
  form: RemovalForm = emptyForm();

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({ profiles: this.suppressionService.list(), trademarks: this.trademarkSuppressionService.list() }).subscribe({
      next: ({ profiles, trademarks }) => {
        this.suppressions.set([
          ...(profiles ?? []).map(item => ({ ...item, target: 'profile' as const })),
          ...(trademarks ?? []).map(item => ({ ...item, target: 'trademark' as const })),
        ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load public-profile removals.');
        this.loading.set(false);
      },
    });
  }

  suppress(): void {
    if (!this.form.url.trim()) {
      this.error.set('Enter the exact Trademarx public profile or trademark detail-page URL to remove.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const request: NewPublicProfileSuppression = {
      url: this.form.url.trim(),
      reason: this.form.reason.trim() || null,
      caseReference: this.form.caseReference.trim() || null,
    };
    const target = this.removalTarget(this.form.url);
    if (!target) {
      this.error.set('Use a public URL under /trademarks-by/ or /trademarks/.');
      this.saving.set(false);
      return;
    }
    const service = target === 'profile' ? this.suppressionService : this.trademarkSuppressionService;
    service.suppress(request).subscribe({
      next: suppression => {
        const item: PublicRemoval = { ...suppression, target };
        this.suppressions.update(items => [item, ...items.filter(existing => !(existing.target === target && existing.id === item.id))]);
        this.form = emptyForm();
        this.saving.set(false);
        this.success.set(target === 'profile'
          ? 'The public profile now returns 410 Gone and is excluded from the sitemap.'
          : 'The trademark detail page now returns 410 Gone and is excluded from the sitemap.');
      },
      error: response => {
        this.error.set(response?.error?.detail || response?.error?.message || 'Could not remove that public profile.');
        this.saving.set(false);
      },
    });
  }

  restore(suppression: PublicRemoval): void {
    this.restoringId.set(suppression.id);
    this.error.set('');
    const service = suppression.target === 'profile' ? this.suppressionService : this.trademarkSuppressionService;
    service.restore(suppression.id).subscribe({
      next: () => {
        this.suppressions.update(items => items.filter(item => !(item.target === suppression.target && item.id === suppression.id)));
        this.restoringId.set(null);
        this.success.set(suppression.target === 'profile'
          ? 'The public profile has been restored and may be included in future sitemap output.'
          : 'The trademark detail page has been restored and may be included in future sitemap output.');
      },
      error: () => {
        this.error.set('Could not restore that public profile.');
        this.restoringId.set(null);
      },
    });
  }

  targetLabel(suppression: PublicRemoval): string {
    return suppression.target === 'profile' ? 'Proprietor profile' : 'Trademark detail';
  }

  private removalTarget(url: string): RemovalTarget | null {
    try {
      const path = new URL(url.trim()).pathname;
      if (/^\/trademarks-by\/[^/]+\/\d+\/?$/.test(path)) return 'profile';
      if (/^\/trademarks\/[^/]+\/?$/.test(path)) return 'trademark';
    } catch {
      // The API reports detailed validation errors for otherwise valid-looking URLs.
    }
    return null;
  }
}
