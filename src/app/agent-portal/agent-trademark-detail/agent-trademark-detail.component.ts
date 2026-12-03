import { Component, OnDestroy, OnInit, signal, computed } from '@angular/core';
import { IconComponent } from '../ui/icon.component';
import { ExportFormat, ExportMenuComponent } from '../ui/export-menu.component';
import { fileSlug, saveBlob } from '../ui/save-blob';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AgentDataService } from '../../shared/services/agent-data.service';
import { TrademarkService } from '../../shared/services/trademark.service';
import { Subscription, switchMap, take, timer } from 'rxjs';
import {
  AGENT_DOCUMENT_TYPES,
  AgentCustomField,
  AgentDocument,
  AgentPortfolioTrademark,
  RegistryProceedings,
  WatchConflictHistory,
} from '../../../models/agent.model';
import { environment } from '../../../environments/environment';
import { getTrademarkDetailNavigation, TrademarkDetailNavigation } from '../ui/trademark-detail-navigation';
import { createTrademarkPrintFrame, printTrademark, PrintSection } from '../ui/print-trademark';
import { trademarkStatusTone } from '../ui/trademark-status';

/**
 * Everything about one mark in the agent's portfolio, and the only place its actions live.
 *
 * The portfolio list previously carried refresh, edit and delete inline. Destructive and
 * registry-touching actions sitting one mis-click apart in a dense table is the wrong place for
 * them — particularly delete, which behaves differently depending on where the mark came from. They
 * belong here, next to the context needed to decide.
 */
@Component({
  selector: 'app-agent-trademark-detail',
  standalone: true,
  imports: [
    IconComponent,
    ExportMenuComponent,
    CommonModule,
    FormsModule,
    RouterModule,
  ],
  templateUrl: './agent-trademark-detail.component.html',
  styleUrl: './agent-trademark-detail.component.scss',
})
export class AgentTrademarkDetailComponent implements OnInit, OnDestroy {
  readonly statusTone = trademarkStatusTone;
  private readonly imageBaseUrl = environment.TrademarkImageBaseUrl;
  readonly documentTypes = AGENT_DOCUMENT_TYPES;

  trademarkId!: number;
  mark = signal<AgentPortfolioTrademark | null>(null);
  loading = signal(true);
  error = signal('');
  notice = signal('');
  journalConflicts = signal<WatchConflictHistory[]>([]);
  journalConflictsLoading = signal(false);
  proceedings = signal<RegistryProceedings | null>(null);
  proceedingsLoading = signal(false);
  hasProceedings = computed(() => {
    const value = this.proceedings();
    return !!value && (value.cases.length > 0 || value.hearings.length > 0);
  });
  latestJournalNo = computed(() =>
    this.journalConflicts().reduce<number | null>(
      (latest, conflict) => conflict.journalNo != null && (latest == null || conflict.journalNo > latest) ? conflict.journalNo : latest,
      null,
    ),
  );
  latestJournalConflicts = computed(() => {
    const journalNo = this.latestJournalNo();
    return journalNo == null ? [] : this.journalConflicts().filter(conflict => conflict.journalNo === journalNo);
  });

  // Actions
  refreshing = signal(false);
  refreshState = signal<
    'idle' | 'queued' | 'fetching' | 'updated' | 'busy' | 'failed'
  >('idle');
  refreshMessage = signal('');
  private refreshPoll?: Subscription;
  private static readonly REFRESH_POLL_INTERVAL_MS = 5000;
  private static readonly REFRESH_MAX_POLLS = 60;
  confirmRemove = signal(false);
  removing = signal(false);

  /**
   * The firm's own spreadsheet columns.
   *
   * Definitions come from the agent's schema and values from this mark's link, so a field the
   * agent has but never filled in for this mark renders as an empty box rather than vanishing.
   * These stay editable whatever the mark's provenance — the register has no opinion on a firm's
   * receipt numbers, so nothing here can contradict it.
   */
  customFields = signal<AgentCustomField[]>([]);
  customValues: Record<string, string> = {};
  savingCustom = signal(false);
  customSaved = signal(false);

  // Documents
  documents = signal<AgentDocument[]>([]);
  documentsLoading = signal(false);
  fetchingRegistryDocuments = signal(false);
  registryDocumentsMessage = signal('');
  private registryDocumentsPoll?: Subscription;
  selectedFile: File | null = null;
  uploadMeta = { documentType: 'OTHER', notes: '', documentDate: '' };
  selectedFiles: File[] = [];
  /** Files the server refused, shown beside the ones that saved. */
  uploadFailures = signal<{ fileName: string; reason: string }[]>([]);
  uploading = signal(false);
  deletingDocId = signal<number | null>(null);
  /**
   * The detail page begins loading its documents alongside the rest of the mark. If an upload
   * finishes before that first request returns, the older response must not replace the newly
   * attached document with its stale list.
   */
  private documentLoadRequest = 0;

  /** Registry-backed marks are read-only; only agent-entered ones can still be edited. */
  editable = computed(() => this.mark()?.editable === true);

  // Export
  exporting = signal<ExportFormat | null>(null);
  private printFrame?: HTMLIFrameElement;

  /** The mark's public B2/CDN artwork URL. */
  artworkUrl = signal<string | null>(null);
  artworkState = signal<'none' | 'loading' | 'ready' | 'failed'>('none');
  readonly backNavigation: TrademarkDetailNavigation;

  constructor(
    private readonly agentDataService: AgentDataService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly trademarkService: TrademarkService,
  ) {
    this.backNavigation = getTrademarkDetailNavigation(this.route.snapshot.queryParamMap.get('from') ?? 'portfolio');
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error.set('No trademark specified.');
      this.loading.set(false);
      return;
    }
    this.trademarkId = id;
    this.load();
    this.loadJournalConflicts();
    this.loadProceedings();
    this.loadDocuments();
    this.loadCustomFields();
  }

  private loadCustomFields(): void {
    this.agentDataService.getCustomFields().subscribe({
      // A firm with no imported spreadsheet has none, which is a normal empty state, not an error.
      next: (fields) => this.customFields.set(fields),
      error: () => this.customFields.set([]),
    });
  }

  private loadJournalConflicts(): void {
    this.journalConflictsLoading.set(true);
    this.agentDataService.getConflictHistory(this.trademarkId).subscribe({
      next: conflicts => {
        this.journalConflicts.set(
          conflicts
            .filter(conflict => conflict.journalNo != null)
            .sort((left, right) => (right.similarityScore ?? 0) - (left.similarityScore ?? 0)),
        );
        this.journalConflictsLoading.set(false);
      },
      error: () => {
        this.journalConflicts.set([]);
        this.journalConflictsLoading.set(false);
      },
    });
  }

  private loadProceedings(): void {
    this.proceedingsLoading.set(true);
    this.agentDataService.getRegistryProceedings(this.trademarkId).subscribe({
      next: proceedings => {
        this.proceedings.set(proceedings);
        this.proceedingsLoading.set(false);
      },
      // Proceedings are supplementary Registry data. The mark must remain usable if this read is unavailable.
      error: () => {
        this.proceedings.set(null);
        this.proceedingsLoading.set(false);
      },
    });
  }

  load(): void {
    this.loading.set(true);
    this.agentDataService.getPortfolioItem(this.trademarkId).subscribe({
      next: (tm) => {
        this.mark.set(tm);
        this.customValues = { ...(tm.customFields ?? {}) };
        this.loading.set(false);
        this.loadArtwork(tm);
      },
      error: () => {
        this.error.set('Could not load this trademark.');
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.printFrame?.remove();
    this.releaseArtwork();
    this.refreshPoll?.unsubscribe();
    this.registryDocumentsPoll?.unsubscribe();
  }

  private loadArtwork(tm: AgentPortfolioTrademark): void {
    this.releaseArtwork();
    if (!this.isImageMark(tm) || !tm.imgUrl) {
      this.artworkState.set('none');
      return;
    }
    this.artworkUrl.set(`${this.imageBaseUrl}${tm.imgUrl}`);
    this.artworkState.set('ready');
  }

  private releaseArtwork(): void {
    this.artworkUrl.set(null);
  }

  /** Device and image marks retain their official artwork; wordmarks use a compact monogram. */
  isImageMark(mark: AgentPortfolioTrademark | null | undefined): boolean {
    const type = (mark?.type ?? '').toUpperCase();
    return type.includes('IMAGE') || type.includes('DEVICE');
  }

  // ── Export ───────────────────────────────────────────────────────────────

  export(format: ExportFormat): void {
    const tm = this.mark();
    if (this.exporting() || !tm) return;
    if (format === 'pdf' && (this.proceedingsLoading() || this.documentsLoading() || this.journalConflictsLoading())) {
      this.error.set('Please wait for the trademark details to finish loading before printing.');
      return;
    }
    this.error.set('');
    this.exporting.set(format);
    if (format === 'pdf') {
      this.printPortfolioTrademark(tm);
      return;
    }
    const key = tm?.applicationNo
      ? String(tm.applicationNo)
      : fileSlug(tm?.name, 'trademark');
    const request = this.agentDataService.exportTrademarkExcel(this.trademarkId);
    request.subscribe({
      next: (blob) => {
        saveBlob(
          blob,
          `trademark-${key}.xlsx`,
        );
        this.exporting.set(null);
      },
      error: () => {
        this.error.set(
          'Could not generate the Excel file.',
        );
        this.exporting.set(null);
      },
    });
  }

  private printPortfolioTrademark(tm: AgentPortfolioTrademark): void {
    const sections: PrintSection[] = [
      { title: 'Publication contacts', fields: [
        { label: 'Proprietor address', value: tm.proprietorAddress },
        { label: 'Agent', value: tm.agentName }, { label: 'Agent address', value: tm.agentAddress },
      ] },
      ...this.proceedings()?.cases.map((item, i) => ({ title: `Registry case ${i + 1}`, fields: [
        { label: 'Type', value: item.caseType }, { label: 'Case number', value: item.caseNumber },
        { label: 'Filed', value: item.caseDate }, { label: 'Status', value: item.caseStatus },
        { label: 'Opponent code', value: item.opponentCode }, { label: 'Opponent', value: item.opponentName },
        { label: 'Opponent address', value: item.opponentAddress }, { label: 'Attorney', value: item.attorneyName },
        { label: 'Attorney address', value: item.attorneyAddress }, { label: 'Decision', value: item.decision },
      ] })) ?? [],
      ...this.proceedings()?.hearings.map((item, i) => ({ title: `Hearing ${i + 1}`, fields: [
        { label: 'Date', value: item.hearingDate }, { label: 'Case number', value: item.registryCaseNo },
        { label: 'Category', value: item.hearingCategory }, { label: 'Slot', value: item.hearingSlot },
        { label: 'Room', value: item.hearingRoom }, { label: 'Hearing link', value: item.hearingUrl },
      ] })) ?? [],
      { title: 'Documents', fields: this.documents().map(doc => ({
        label: doc.originalFileName || 'Document', value: [this.documentTypeLabel(doc.documentType), doc.documentDate, doc.notes].filter(Boolean).join(' · '),
      })) },
      { title: 'Custom columns', fields: this.customFields().map(field => ({ label: field.label, value: this.customValues[field.fieldKey] || '—' })) },
      { title: 'Journal watchdog', fields: this.latestJournalConflicts().map(item => ({
        label: item.conflictingTrademarkName || 'Unnamed conflicting mark',
        value: `Class ${item.conflictingTmClass || '—'} · ${item.riskLevel || 'Unrated'} · ${Math.round((item.similarityScore || 0) * 100)}%`,
      })) },
    ];
    this.printFrame ??= createTrademarkPrintFrame();
    void printTrademark(this.printFrame, {
      name: tm.name, applicationNo: tm.applicationNo, trademarkStatus: tm.trademarkStatus,
      artworkUrl: this.artworkUrl(), details: tm.details,
      fields: [
        { label: 'Proprietor', value: tm.proprietorName }, { label: 'Nice classification', value: tm.tmClass },
        { label: 'Filing date', value: tm.applicationDate }, { label: 'Renewal due date', value: tm.renewalDate },
        { label: 'State', value: tm.state }, { label: 'Publication source', value: tm.source },
        { label: 'Mark type', value: tm.type }, { label: 'Last confirmed', value: tm.registrySyncedDate },
      ],
      sections,
    }).catch(() => this.error.set('Could not prepare the print view. Please try again.'))
      .finally(() => this.exporting.set(null));
  }

  // ── Registry refresh ─────────────────────────────────────────────────────

  refresh(): void {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.refreshState.set('queued');
    this.refreshMessage.set(
      'Sending this application to the trademark registry…',
    );
    this.notice.set('');
    this.agentDataService.refreshFromRegistry(this.trademarkId).subscribe({
      next: (res) => {
        switch (res.state) {
          case 'QUEUED':
            this.refreshState.set('fetching');
            this.refreshMessage.set(
              'Searching the trademark registry — this can take a couple of minutes.',
            );
            this.pollRegistryRefresh();
            break;
          case 'BUSY':
            this.finishRefresh(
              'busy',
              'The registry queue is busy right now. Please try again in a few minutes.',
            );
            break;
          case 'NO_APPLICATION_NO':
            this.finishRefresh(
              'failed',
              'This mark has no application number, so there is nothing to look up yet.',
            );
            break;
          default:
            this.finishRefresh(
              'failed',
              'The registry did not accept the refresh request. Please try again.',
            );
        }
      },
      error: () => {
        this.finishRefresh(
          'failed',
          'Could not reach the trademark registry. Please try again in a few minutes.',
        );
      },
    });
  }

  private pollRegistryRefresh(): void {
    const applicationNo = this.mark()?.applicationNo;
    if (!applicationNo) {
      this.finishRefresh(
        'failed',
        'This mark has no application number, so there is nothing to look up yet.',
      );
      return;
    }
    let settled = false;
    this.refreshPoll?.unsubscribe();
    this.refreshPoll = timer(
      AgentTrademarkDetailComponent.REFRESH_POLL_INTERVAL_MS,
      AgentTrademarkDetailComponent.REFRESH_POLL_INTERVAL_MS,
    )
      .pipe(
        take(AgentTrademarkDetailComponent.REFRESH_MAX_POLLS),
        switchMap(() =>
          this.trademarkService.getLiveRefreshStatus(applicationNo),
        ),
      )
      .subscribe({
        next: (response) => {
          if (response.state === 'COMPLETED') {
            settled = true;
            this.load();
            this.loadProceedings();
            this.finishRefresh(
              'updated',
              'Updated with the latest details from the trademark registry.',
            );
            this.refreshPoll?.unsubscribe();
          } else if (['FAILED', 'NOT_FOUND', 'NONE'].includes(response.state)) {
            settled = true;
            this.finishRefresh(
              'failed',
              'The registry could not return this application. Please try again later.',
            );
            this.refreshPoll?.unsubscribe();
          }
        },
        error: () => {
          settled = true;
          this.finishRefresh(
            'failed',
            'Could not reach the trademark registry. Please try again in a few minutes.',
          );
        },
        complete: () => {
          if (!settled) {
            this.finishRefresh(
              'failed',
              'The registry is taking longer than usual. Please try again in a few minutes.',
            );
          }
        },
      });
  }

  private finishRefresh(
    state: 'updated' | 'busy' | 'failed',
    message: string,
  ): void {
    this.refreshing.set(false);
    this.refreshState.set(state);
    this.refreshMessage.set(message);
  }

  // ── Remove from portfolio ────────────────────────────────────────────────

  /**
   * Wording is deliberately "remove from portfolio", not "delete". For a mark that came from the
   * register this only drops the agent's link to it — the record itself is public data and stays.
   */
  removeFromPortfolio(): void {
    this.removing.set(true);
    this.agentDataService.deletePortfolioItem(this.trademarkId).subscribe({
      next: () => {
        this.removing.set(false);
        this.router.navigate(this.backNavigation.commands);
      },
      error: () => {
        this.removing.set(false);
        this.confirmRemove.set(false);
        this.error.set('Could not remove this mark from your portfolio.');
      },
    });
  }

  // ── Custom fields ────────────────────────────────────────────────────────

  /**
   * Saves this mark's values for the firm's own fields.
   *
   * Every known key is sent, including the empty ones: the server merges rather than replaces, and
   * an emptied box has to arrive as a blank so the key is removed. Sending only the filled ones
   * would make clearing a field impossible.
   */
  saveCustomFields(): void {
    this.savingCustom.set(true);
    this.customSaved.set(false);
    const payload: Record<string, string | null> = {};
    for (const field of this.customFields()) {
      payload[field.fieldKey] = this.customValues[field.fieldKey] ?? '';
    }
    this.agentDataService
      .updatePortfolioLink(this.trademarkId, { customFields: payload })
      .subscribe({
        next: () => {
          this.savingCustom.set(false);
          this.customSaved.set(true);
        },
        error: () => {
          this.savingCustom.set(false);
          this.error.set('Could not save these details.');
        },
      });
  }

  // ── Documents ────────────────────────────────────────────────────────────

  fetchRegistryDocuments(): void {
    if (this.fetchingRegistryDocuments()) return;
    this.fetchingRegistryDocuments.set(true);
    this.registryDocumentsMessage.set('Requesting documents from IP India…');
    this.agentDataService.requestRegistryDocuments(this.trademarkId).subscribe({
      next: () => this.pollRegistryDocuments(),
      error: () => {
        this.fetchingRegistryDocuments.set(false);
        this.registryDocumentsMessage.set('Could not request registry documents. Please try again.');
      },
    });
  }

  private pollRegistryDocuments(): void {
    let settled = false;
    this.registryDocumentsPoll?.unsubscribe();
    this.registryDocumentsPoll = timer(5000, 5000).pipe(
      take(60),
      switchMap(() => this.agentDataService.registryDocumentsStatus(this.trademarkId)),
    ).subscribe({
      next: ({ state }) => {
        if (state === 'COMPLETED') {
          settled = true;
          this.fetchingRegistryDocuments.set(false);
          this.registryDocumentsMessage.set('Registry documents checked. Available documents are listed below.');
          this.loadDocuments();
          this.registryDocumentsPoll?.unsubscribe();
        } else if (state === 'FAILED' || state === 'NOT_FOUND' || state === 'NONE') {
          settled = true;
          this.fetchingRegistryDocuments.set(false);
          this.registryDocumentsMessage.set('Could not retrieve registry documents. Please try again.');
          this.registryDocumentsPoll?.unsubscribe();
        }
      },
      error: () => {
        settled = true;
        this.fetchingRegistryDocuments.set(false);
        this.registryDocumentsMessage.set('Could not check the request. Please try again later.');
      },
      complete: () => {
        if (!settled) {
          this.fetchingRegistryDocuments.set(false);
          this.registryDocumentsMessage.set('The registry is taking longer than usual. Check the documents again later.');
        }
      },
    });
  }

  loadDocuments(): void {
    const request = ++this.documentLoadRequest;
    this.documentsLoading.set(true);
    this.agentDataService.listDocuments(this.trademarkId).subscribe({
      next: (docs) => {
        if (request !== this.documentLoadRequest) return;
        this.documents.set(docs);
        this.documentsLoading.set(false);
      },
      error: () => {
        if (request === this.documentLoadRequest) {
          this.documentsLoading.set(false);
        }
      },
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFiles = Array.from(input.files ?? []);
    this.selectedFile = this.selectedFiles[0] ?? null;
  }

  removeSelected(index: number): void {
    this.selectedFiles = this.selectedFiles.filter((_, i) => i !== index);
    this.selectedFile = this.selectedFiles[0] ?? null;
  }

  /**
   * Uploads everything selected in one request.
   *
   * <p>Always the bulk endpoint, even for a single file — one code path rather than two, and the
   * per-file result is what lets a batch report "eight saved, one refused" instead of failing
   * whole. Agents scan a folder of correspondence at a time; refusing all nine because one is a
   * .heic would mean working out which and dragging the rest again.
   *
   * <p>One type applies to the batch. Per-file typing is a form filled in twenty times; the
   * document library lets them correct a type afterwards in one click instead.
   */
  upload(): void {
    if (this.selectedFiles.length === 0 || this.uploading()) return;
    this.uploading.set(true);
    this.error.set('');
    this.uploadFailures.set([]);

    this.agentDataService
      .uploadDocuments(this.trademarkId, this.selectedFiles, {
        documentType: this.uploadMeta.documentType,
        notes: this.uploadMeta.notes,
      })
      .subscribe({
        next: (result) => {
          this.documents.set([...(result.uploaded ?? []), ...this.documents()]);
          this.uploadFailures.set(result.failures ?? []);
          this.uploading.set(false);
          this.selectedFiles = [];
          this.selectedFile = null;
          this.uploadMeta = {
            documentType: 'OTHER',
            notes: '',
            documentDate: '',
          };
          // Re-read the mark's own collection after the write. Apart from picking up the server's
          // final ordering, this prevents a request started before upload from hiding the document.
          this.loadDocuments();
        },
        error: (err) => {
          this.uploading.set(false);
          this.error.set(
            err?.error?.message ||
              err?.error?.title ||
              'Could not upload those files.',
          );
        },
      });
  }

  /**
   * Downloads through the API and hands the browser a blob.
   *
   * These files are stored outside every web-served directory, so there is no URL to link to — the
   * bytes only come back through the endpoint that checks the caller owns them.
   */
  download(doc: AgentDocument): void {
    this.agentDataService.downloadDocument(doc.id).subscribe({
      next: (blob) =>
        saveBlob(blob, doc.originalFileName || `document-${doc.id}`),
      error: () => this.error.set('Could not download that document.'),
    });
  }

  deleteDocument(doc: AgentDocument): void {
    this.deletingDocId.set(doc.id);
    this.agentDataService.deleteDocument(doc.id).subscribe({
      next: () => {
        this.documents.set(this.documents().filter((d) => d.id !== doc.id));
        this.deletingDocId.set(null);
      },
      error: () => {
        this.deletingDocId.set(null);
        this.error.set('Could not delete that document.');
      },
    });
  }

  documentTypeLabel(value: string | undefined): string {
    return this.documentTypes.find((t) => t.value === value)?.label ?? 'Other';
  }

  formatSize(bytes: number | undefined): string {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /** Compact fallback for a mark without a visual specimen. */
  trademarkInitials(name: string | undefined): string {
    const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'TM';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return words
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  }

  proceedingLabel(value: string | null | undefined): string {
    return (value ?? 'Registry proceeding')
      .replaceAll('_', ' ')
      .toLowerCase()
      .replace(/\b\w/g, letter => letter.toUpperCase());
  }
}
