import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, distinctUntilChanged, map, merge, of, switchMap, tap } from 'rxjs';
import { ApplicationConfigService } from '../../core/config/application-config.service';
import { OutreachPaginationComponent } from './outreach-pagination.component';

interface OutreachAttempt {
  agentName: string | null;
  email: string;
  status: string;
  createdAt: string;
  acceptedAt: string | null;
  firstOpenedAt: string | null;
  digestSubject: string | null;
  digestPreviewedAt: string | null;
}

@Component({
  selector: 'app-admin-outreach-history',
  standalone: true,
  imports: [DatePipe, OutreachPaginationComponent],
  styleUrl: './admin-outreach-history.component.scss',
  templateUrl: './admin-outreach-history.component.html',
})
export class AdminOutreachHistoryComponent implements OnInit {
  readonly campaign = input.required<'LAUNCH' | 'UPDATES'>();
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly endpoint = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach/history');
  private readonly refreshes = new Subject<void>();
  protected readonly pageSize = 20;
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly items = signal<OutreachAttempt[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);

  ngOnInit(): void {
    merge(
      this.route.queryParamMap.pipe(
        map(params => Math.floor(Number(params.get('historyPage'))) || 1),
        map(page => Math.max(1, Math.min(1_000_001, page))),
        distinctUntilChanged(),
      ),
      this.refreshes.pipe(map(() => this.page())),
    ).pipe(
      tap(() => { this.loading.set(true); this.failed.set(false); }),
      switchMap(page => this.http.get<{ items: OutreachAttempt[]; total: number }>(this.endpoint, {
        params: { page: page - 1, campaign: this.campaign() },
      }).pipe(
        map(result => ({ page, result })),
        catchError(() => of({ page, result: null })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ page, result }) => {
      this.loading.set(false);
      this.page.set(page);
      if (!result) { this.failed.set(true); return; }
      const last = Math.max(1, Math.ceil(result.total / this.pageSize));
      if (page > last) { this.changePage(last, true); return; }
      this.total.set(result.total);
      this.items.set(result.items);
    });
  }

  protected changePage(page: number, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { historyPage: page > 1 ? page : null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  protected refresh(): void { this.refreshes.next(); }

  protected statusLabel(status: string): string {
    if (status === 'ACCEPTED') return 'Accepted by mail server';
    if (status === 'FAILED') return 'Send failed';
    return 'Delivery unconfirmed';
  }
}
