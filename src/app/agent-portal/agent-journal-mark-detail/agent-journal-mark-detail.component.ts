import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Subscription, switchMap, take, timer } from 'rxjs';
import { ITrademark } from '../../../models/trademark.model';
import { environment } from '../../../environments/environment';
import { TrademarkService } from '../../shared/services/trademark.service';
import { IconComponent } from '../ui/icon.component';
import { AgentDataService } from '../../shared/services/agent-data.service';
import { ExportFormat, ExportMenuComponent } from '../ui/export-menu.component';
import { fileSlug, saveBlob } from '../ui/save-blob';
import { getTrademarkDetailNavigation, TrademarkDetailNavigation } from '../ui/trademark-detail-navigation';

type RefreshState = 'idle' | 'fetching' | 'updated' | 'fresh' | 'busy' | 'failed';

@Component({
  selector: 'app-agent-journal-mark-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent, ExportMenuComponent],
  templateUrl: './agent-journal-mark-detail.component.html',
  styleUrls: [
    '../agent-trademark-detail/agent-trademark-detail.component.scss',
    './agent-journal-mark-detail.component.scss',
  ],
})
export class AgentJournalMarkDetailComponent implements OnInit, OnDestroy {
  trademarkId!: number;
  trademark = signal<ITrademark | null>(null);
  loading = signal(true);
  error = signal('');
  refreshState = signal<RefreshState>('idle');
  refreshMessage = signal('');
  exporting = signal<ExportFormat | null>(null);
  readonly baseUrl = environment.BaseApiUrl;
  readonly imageBaseUrl = environment.TrademarkImageBaseUrl;
  readonly backNavigation: TrademarkDetailNavigation;
  private refreshPoll?: Subscription;
  private printFrame?: HTMLIFrameElement;
  private readonly pollIntervalMs = 5000;
  private readonly maxPolls = 60;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly trademarkService: TrademarkService,
    private readonly agentDataService: AgentDataService,
  ) {
    this.backNavigation = getTrademarkDetailNavigation(this.route.snapshot.queryParamMap.get('from'));
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error.set('No journal trademark was specified.');
      this.loading.set(false);
      return;
    }
    this.trademarkId = id;
    this.trademarkService.find(id).subscribe({
      next: response => {
        this.trademark.set(response.body);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load this trademark.');
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.refreshPoll?.unsubscribe();
    this.printFrame?.remove();
  }

  imageUrl(): string {
    return this.trademark()?.imgUrl
      ? `${this.imageBaseUrl}${this.trademark()!.imgUrl}`
      : '/assets/images/trademark.png';
  }

  export(format: ExportFormat): void {
    const tm = this.trademark();
    if (this.exporting() || !tm) return;
    this.exporting.set(format);
    if (format === 'pdf') {
      this.printTrademark(tm);
      return;
    }
    const key = tm?.applicationNo ? String(tm.applicationNo) : fileSlug(tm?.name, 'journal-mark');
    const request = this.agentDataService.exportJournalTrademarkExcel(this.trademarkId);
    request.subscribe({
      next: blob => {
        saveBlob(blob, `journal-mark-${key}.xlsx`);
        this.exporting.set(null);
      },
      error: () => {
        this.error.set('Could not generate the Excel file.');
        this.exporting.set(null);
      },
    });
  }

  private printTrademark(tm: ITrademark): void {
    if (!this.printFrame) {
      this.printFrame = document.createElement('iframe');
      this.printFrame.title = 'Printable trademark record';
      this.printFrame.setAttribute('aria-hidden', 'true');
      Object.assign(this.printFrame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
      document.body.appendChild(this.printFrame);
    }
    const frame = this.printFrame;
    const doc = frame.contentDocument;
    if (!doc || !frame.contentWindow) {
      this.exporting.set(null);
      this.error.set('Could not prepare the print view. Please try again.');
      return;
    }
    const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, char =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
    );
    const field = (label: string, value: unknown): string =>
      `<div class="field"><span class="label">${escape(label)}</span><span>${escape(value || '—')}</span></div>`;
    const type = tm.type === 'IMAGEMARK' ? 'Image (Device)' : tm.type || 'Wordmark';
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Trademark record — ${escape(tm.applicationNo || tm.name || 'mark')}</title>
      <style>
        @page { size: A4; margin: 15mm; }
        * { box-sizing: border-box; } body { color: #202a36; font: 10pt Arial, sans-serif; }
        header { border-bottom: 3px solid #1f4e79; padding-bottom: 12px; margin-bottom: 18px; }
        h1 { margin: 0 0 4px; font-size: 20pt; } h2 { color: #1f4e79; font-size: 12pt; margin: 22px 0 10px; }
        .meta, .label { color: #596575; } .summary { display: flex; gap: 20px; align-items: flex-start; }
        .artwork { width: 120px; height: 120px; object-fit: contain; border: 1px solid #d8dde4; flex-shrink: 0; }
        .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; flex: 1; }
        .field { overflow-wrap: anywhere; white-space: pre-wrap; } .label { display: block; font-size: 8pt; font-weight: bold; text-transform: uppercase; margin-bottom: 3px; }
        .description { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; }
        footer { margin-top: 22px; border-top: 1px solid #d8dde4; padding-top: 8px; color: #596575; font-size: 8pt; }
      </style></head><body>
      <header><h1>${escape(tm.name || 'Untitled mark')}</h1><div class="meta">Trademark record · Application ${escape(tm.applicationNo || '—')} · ${escape(tm.trademarkStatus || 'Status pending')}</div></header>
      <h2>Trademark application details</h2><div class="summary">
      <img class="artwork" src="${escape(this.imageUrl())}" alt="Trademark artwork">
      <div class="fields">${field('Party', tm.proprietorName)}${field('Nice classification', tm.tmClass)}${field('Filing date', tm.applicationDate?.format('DD MMM YYYY'))}${field('Journal number', tm.journalNo)}${field('Jurisdiction', tm.headOffice)}${field('Mark type', type)}</div></div>
      <h2>Goods &amp; services</h2><div class="description">${escape(tm.details || 'No description on record.')}</div>
      <h2>Publication contacts</h2><div class="fields">${field('Party address', tm.proprietorAddress || 'Not published')}${field('Agent', tm.agentName || 'Not published')}${field('Agent address', tm.agentAddress || 'Not published')}</div>
      <h2>Journal reference</h2><div class="fields">${field('Journal number', tm.journalNo)}${field('Page number', tm.pageNo)}</div>
      <footer>Registry record · Generated ${escape(new Date().toLocaleDateString('en-IN'))}</footer></body></html>`);
    doc.close();
    const artwork = doc.images[0];
    const ready = artwork.complete ? Promise.resolve() : new Promise<void>(resolve => {
      const timer = window.setTimeout(resolve, 5000);
      const finish = (): void => { window.clearTimeout(timer); resolve(); };
      artwork.addEventListener('load', finish, { once: true });
      artwork.addEventListener('error', finish, { once: true });
    });
    void ready.then(() => {
      this.exporting.set(null);
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    });
  }

  refresh(): void {
    const applicationNo = this.trademark()?.applicationNo;
    if (!applicationNo || this.refreshState() === 'fetching') return;
    this.refreshPoll?.unsubscribe();
    this.refreshState.set('fetching');
    this.refreshMessage.set('Checking the trademark registry — this can take a couple of minutes.');
    this.trademarkService.requestLiveRefresh(applicationNo).subscribe({
      next: response => {
        if (response.state === 'QUEUED' || response.state === 'FETCHING') this.poll(applicationNo);
        else if (response.state === 'FRESH') this.finish('fresh', 'Already up to date — checked in the last 24 hours.');
        else if (response.state === 'BUSY') this.finish('busy', 'The registry queue is full. Please try again in a few minutes.');
        else this.fail();
      },
      error: () => this.fail(),
    });
  }

  private poll(applicationNo: number): void {
    let settled = false;
    this.refreshPoll = timer(this.pollIntervalMs, this.pollIntervalMs)
      .pipe(take(this.maxPolls), switchMap(() => this.trademarkService.getLiveRefreshStatus(applicationNo)))
      .subscribe({
        next: response => {
          if (response.state === 'COMPLETED') {
            settled = true;
            if (response.trademark) {
              this.trademark.set({ ...this.trademark(), ...this.trademarkService.convertDateFromServer(response.trademark) });
            }
            this.finish('updated', 'Updated with the latest details from the trademark registry.');
            this.refreshPoll?.unsubscribe();
          } else if (['FAILED', 'NOT_FOUND', 'NONE'].includes(response.state)) {
            settled = true;
            this.fail();
            this.refreshPoll?.unsubscribe();
          }
        },
        error: () => {
          settled = true;
          this.fail();
        },
        complete: () => {
          if (!settled) this.finish('failed', 'The registry is taking longer than usual. Please try again later.');
        },
      });
  }

  private finish(state: RefreshState, message: string): void {
    this.refreshState.set(state);
    this.refreshMessage.set(message);
  }

  private fail(): void {
    this.finish('failed', 'Could not reach the trademark registry. Please try again in a few minutes.');
  }
}
