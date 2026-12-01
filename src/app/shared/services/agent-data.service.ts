import { Injectable, signal, inject } from '@angular/core';
import { LeadAcquisitionService } from './lead-acquisition.service';
import {
  HttpClient,
  HttpContext,
  HttpEvent,
  HttpEventType,
  HttpParams,
  HttpResponse,
} from '@angular/common/http';
import { filter, map, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SUPPRESS_ENTITLEMENT_PROMPT } from '../../interceptor/entitlement-request-context';
import {
  AgentClaimRequest,
  AgentClaimResult,
  AgentDashboardStats,
  AgentDirectoryEntry,
  AgentHomeDirectoryEntry,
  AgentHomeLiveSnapshot,
  AgentHomePortfolioPreview,
  AgentHomeRenewalPreview,
  AgentBulkUploadResult,
  AgentDocument,
  AgentDocumentLibraryPage,
  AgentDocumentLibrarySummary,
  AgentBranding,
  CompetitorAddResult,
  CompetitorFeedPage,
  CompetitorWatch,
  Deadline,
  SearchReport,
  AgentImportSummary,
  IsoCertificate,
  IsoCertificateDocument,
  IsoCustomField,
  IsoPartySuggestion,
  AgentJournalConflict,
  AgentJournalSummary,
  AgentJournalWatchResult,
  AgentImportResult,
  AgentPortfolioFilterOptions,
  AgentPortfolioQuery,
  AgentCustomField,
  AgentPortfolioTrademark,
  RegistryProceedings,
  AgentProfile,
  AgentPublicProfile,
  AgentRegistration,
  AgentNewFiling,
  NewFilingWatchRun,
  ProprietorDirectoryEntry,
  WatchConflictHistory,
} from '../../../models/agent.model';
import { ITrademark } from '../../../models/trademark.model';

/**
 * How far back an unrenewed mark still counts as overdue rather than lost.
 *
 * Twelve months: for six months after expiry a mark can still be renewed with a surcharge
 * (s.25(3)), and for a year after it the owner can apply for restoration (s.25(4)). Past that there
 * is nothing left to action, so listing it would only be noise.
 */
export const OVERDUE_RENEWAL_LOOKBACK_DAYS = 365;

/** The hearings badge counts the coming week - enough warning to prepare, not a month of noise. */
export const HEARING_BADGE_DAYS = 7;

/** What the sidenav badges under Deadlines show. */
export interface DeadlineCounts {
  overdueRenewals: number;
  hearingsThisWeek: number;
}

@Injectable({ providedIn: 'root' })
export class AgentDataService {
  private readonly acquisition = inject(LeadAcquisitionService);
  private readonly base = `${environment.BaseApiUrl}api`;

  constructor(private readonly http: HttpClient) {}

  // ── ISO certificate docket ─────────────────────────────────────────────

  getIsoCertificates(
    options: {
      q?: string;
      isoType?: string;
      sort?: string;
      dir?: 'asc' | 'desc';
    } = {},
  ): Observable<IsoCertificate[]> {
    let params = new HttpParams();
    if (options.q?.trim()) params = params.set('q', options.q.trim());
    if (options.isoType) params = params.set('isoType', options.isoType);
    if (options.sort) params = params.set('sort', options.sort);
    if (options.dir) params = params.set('dir', options.dir);
    return this.http.get<IsoCertificate[]>(
      `${this.base}/agent-portal/iso-certificates`,
      { params },
    );
  }

  addIsoCertificate(data: Partial<IsoCertificate>): Observable<IsoCertificate> {
    return this.http.post<IsoCertificate>(
      `${this.base}/agent-portal/iso-certificates`,
      data,
    );
  }

  updateIsoCertificate(
    id: number,
    data: Partial<IsoCertificate>,
  ): Observable<IsoCertificate> {
    return this.http.put<IsoCertificate>(
      `${this.base}/agent-portal/iso-certificates/${id}`,
      data,
    );
  }

  deleteIsoCertificate(id: number): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/agent-portal/iso-certificates/${id}`,
    );
  }

  getIsoCustomFields(): Observable<IsoCustomField[]> {
    return this.http.get<IsoCustomField[]>(
      `${this.base}/agent-portal/iso-certificates/custom-fields`,
    );
  }

  createIsoCustomField(
    label: string,
    dataType: IsoCustomField['dataType'],
  ): Observable<IsoCustomField> {
    return this.http.post<IsoCustomField>(
      `${this.base}/agent-portal/iso-certificates/custom-fields`,
      { label, dataType },
    );
  }

  updateIsoCustomField(
    id: number,
    changes: Partial<Pick<IsoCustomField, 'label' | 'showInList'>>,
  ): Observable<IsoCustomField> {
    return this.http.patch<IsoCustomField>(
      `${this.base}/agent-portal/iso-certificates/custom-fields/${id}`,
      changes,
    );
  }

  getIsoPartySuggestions(q: string): Observable<IsoPartySuggestion[]> {
    return this.http.get<IsoPartySuggestion[]>(
      `${this.base}/agent-portal/iso-certificates/party-suggestions`,
      { params: { q } },
    );
  }

  listIsoDocuments(
    certificateId: number,
  ): Observable<IsoCertificateDocument[]> {
    return this.http.get<IsoCertificateDocument[]>(
      `${this.base}/agent-portal/iso-certificates/${certificateId}/documents`,
    );
  }

  uploadIsoDocument(
    certificateId: number,
    file: File,
  ): Observable<IsoCertificateDocument> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<IsoCertificateDocument>(
      `${this.base}/agent-portal/iso-certificates/${certificateId}/documents`,
      form,
    );
  }

  downloadIsoDocument(
    certificateId: number,
    documentId: number,
  ): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/iso-certificates/${certificateId}/documents/${documentId}/download`,
      { responseType: 'blob' },
    );
  }

  deleteIsoDocument(
    certificateId: number,
    documentId: number,
  ): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/agent-portal/iso-certificates/${certificateId}/documents/${documentId}`,
    );
  }

  // Registration (public)
  registerAgent(
    data: AgentRegistration,
  ): Observable<HttpResponse<AgentProfile>> {
    return this.http.post<AgentProfile>(
      `${this.base}/agent-portal/register`,
      { ...data, acquisition: this.acquisition.forAgentSignup() },
      { observe: 'response' },
    );
  }

  // Profile

  /**
   * The signed-in agent's own profile, as last fetched or saved.
   *
   * Held here rather than in one component because the shell shows the firm name in the sidebar
   * while the profile screen edits it — a signal keeps the two in step without the shell
   * re-fetching after every save.
   */
  private readonly profileState = signal<AgentProfile | null>(null);
  readonly agentProfile = this.profileState.asReadonly();

  getProfile(): Observable<AgentProfile> {
    return this.http
      .get<AgentProfile>(`${this.base}/agent-portal/profile`)
      .pipe(tap((p) => this.profileState.set(p)));
  }

  updateProfile(data: Partial<AgentProfile>): Observable<AgentProfile> {
    return this.http
      .put<AgentProfile>(`${this.base}/agent-portal/profile`, data)
      .pipe(tap((p) => this.profileState.set(p)));
  }

  // Dashboard
  getDashboardStats(): Observable<AgentDashboardStats> {
    return this.http.get<AgentDashboardStats>(
      `${this.base}/agent-portal/dashboard/stats`,
    );
  }

  // Portfolio CRUD
  /**
   * One page of the portfolio, narrowed by the server.
   *
   * Filters go to the API rather than being applied to the rows already in hand: the client only
   * ever holds one page of twenty, so filtering locally searched 20 marks out of thousands and
   * almost always came back empty.
   */
  getPortfolio(
    page = 0,
    size = 20,
    query: AgentPortfolioQuery = {},
  ): Observable<HttpResponse<AgentPortfolioTrademark[]>> {
    const params = this.portfolioParams(query)
      .set('page', page)
      .set('size', size);
    return this.http.get<AgentPortfolioTrademark[]>(
      `${this.base}/agent-portal/portfolio`,
      {
        params,
        observe: 'response',
      },
    );
  }

  /** The listing's filter and sort as query params — shared by the listing and both exports. */
  private portfolioParams(query: AgentPortfolioQuery): HttpParams {
    let params = new HttpParams();
    if (query.search?.trim()) {
      params = params.set('search', query.search.trim());
      if (query.searchBy) {
        params = params.set('searchBy', query.searchBy);
      }
    }
    if (query.status) {
      params = params.set('status', query.status);
    }
    if (query.tmClass != null) {
      params = params.set('tmClass', query.tmClass);
    }
    if (query.filingYear != null) {
      params = params.set('filingYear', query.filingYear);
    }
    if (query.renewalDue) {
      params = params.set('renewalDue', 'true');
    }
    if (query.sort) {
      params = params.set('sort', `${query.sort.field},${query.sort.dir}`);
    }
    return params;
  }

  /** The status buckets and classes actually present in this agent's portfolio, with counts. */
  getPortfolioFilterOptions(): Observable<AgentPortfolioFilterOptions> {
    return this.http.get<AgentPortfolioFilterOptions>(
      `${this.base}/agent-portal/portfolio/filter-options`,
    );
  }

  getPortfolioItem(id: number): Observable<AgentPortfolioTrademark> {
    return this.http.get<AgentPortfolioTrademark>(
      `${this.base}/agent-portal/portfolio/${id}`,
    );
  }

  getRegistryProceedings(id: number): Observable<RegistryProceedings> {
    return this.http.get<RegistryProceedings>(
      `${this.base}/agent-portal/portfolio/${id}/registry-proceedings`,
    );
  }

  addToPortfolio(
    data: AgentPortfolioTrademark,
  ): Observable<AgentPortfolioTrademark> {
    return this.http.post<AgentPortfolioTrademark>(
      `${this.base}/agent-portal/portfolio`,
      data,
    );
  }

  addPortfolioItem(
    data: Partial<AgentPortfolioTrademark>,
  ): Observable<AgentPortfolioTrademark> {
    return this.http.post<AgentPortfolioTrademark>(
      `${this.base}/agent-portal/portfolio`,
      data,
    );
  }

  updatePortfolioItem(
    id: number,
    data: Partial<AgentPortfolioTrademark>,
  ): Observable<AgentPortfolioTrademark> {
    return this.http.put<AgentPortfolioTrademark>(
      `${this.base}/agent-portal/portfolio/${id}`,
      data,
    );
  }

  deletePortfolioItem(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/agent-portal/portfolio/${id}`);
  }

  // Excel import
  previewImport(file: File): Observable<AgentImportResult> {
    return this.previewImportWithProgress(file).pipe(
      filter(
        (event): event is HttpResponse<AgentImportResult> =>
          event.type === HttpEventType.Response,
      ),
      map((event) => event.body as AgentImportResult),
    );
  }

  /** Upload events let the inline portfolio importer show both file-transfer and parsing states. */
  previewImportWithProgress(
    file: File,
  ): Observable<HttpEvent<AgentImportResult>> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<AgentImportResult>(
      `${this.base}/agent-portal/portfolio/preview`,
      form,
      {
        observe: 'events',
        reportProgress: true,
      },
    );
  }

  /**
   * batchId comes from the preview response so both calls share one retained-upload record.
   *
   * All usable spreadsheet columns are retained automatically, so the import request has no
   * per-column selection state to lose or accidentally omit.
   */
  confirmImport(batchId: number): Observable<AgentImportResult> {
    return this.http.post<AgentImportResult>(
      `${this.base}/agent-portal/portfolio/import`,
      {},
      {
        params: new HttpParams().set('batchId', batchId),
      },
    );
  }

  /** Every conflict recorded across the whole portfolio — what the digest email links to. */
  getAllConflicts(): Observable<WatchConflictHistory[]> {
    return this.http.get<WatchConflictHistory[]>(
      `${this.base}/agent-portal/watch/conflicts`,
    );
  }

  /** Recent registry filings, newest first. Filters are applied by the API before its result limit. */
  getLatestNewFilings(filters: {
    days?: number;
    searchField?: 'name' | 'agentName' | 'proprietorName' | 'applicationNo';
    searchTerm?: string;
    tmClass?: number | null;
  } = {}): Observable<AgentNewFiling[]> {
    let params = new HttpParams().set('days', filters.days ?? 7);
    if (filters.searchField) params = params.set('searchField', filters.searchField);
    if (filters.searchTerm?.trim()) params = params.set('searchTerm', filters.searchTerm.trim());
    if (filters.tmClass != null) params = params.set('tmClass', filters.tmClass);
    return this.http.get<AgentNewFiling[]>(`${this.base}/agent-portal/watch/new-filings`, {
      params,
    });
  }

  /** Queues an on-demand comparison; poll the returned run instead of holding the request open. */
  runNewFilingConflictWatch(): Observable<NewFilingWatchRun> {
    return this.http.post<NewFilingWatchRun>(
      `${this.base}/agent-portal/watch/conflicts/run`,
      {},
    );
  }

  getNewFilingConflictWatchRun(runId: string): Observable<NewFilingWatchRun> {
    return this.http.get<NewFilingWatchRun>(`${this.base}/agent-portal/watch/conflicts/runs/${runId}`);
  }

  /**
   * Saved conflicts for one portfolio mark, including the journal issue that produced each hit.
   *
   * This is an optional panel on the otherwise-free portfolio detail view. A Free account still
   * receives the normal 402 from the API, but loading the page must not turn that passive request
   * into a checkout modal.
   */
  getConflictHistory(trademarkId: number): Observable<WatchConflictHistory[]> {
    return this.http.get<WatchConflictHistory[]>(
      `${this.base}/agent-portal/portfolio/${trademarkId}/conflict-history`,
      { context: new HttpContext().set(SUPPRESS_ENTITLEMENT_PROMPT, true) },
    );
  }

  /** Set a conflict aside, or bring it back. `OPPOSING` is not settable here — use opposeConflict. */
  setConflictStatus(
    id: number,
    status: 'OPEN' | 'DISMISSED',
  ): Observable<void> {
    return this.http.patch<void>(
      `${this.base}/agent-portal/watch/conflicts/${id}`,
      { status },
    );
  }

  /** Convert a journal conflict into an opposition-window deadline. Returns the created deadline. */
  opposeConflict(id: number): Observable<Deadline> {
    return this.http.post<Deadline>(
      `${this.base}/agent-portal/watch/conflicts/${id}/oppose`,
      {},
    );
  }

  // Phase 2 — Portfolio export
  /** The caller's own upload history — backs the "we're checking your file" banner. */
  getOwnImports(): Observable<AgentImportSummary[]> {
    return this.http.get<AgentImportSummary[]>(
      `${this.base}/agent-portal/imports`,
    );
  }

  // ── Documents ────────────────────────────────────────────────────────────

  listDocuments(trademarkId: number): Observable<AgentDocument[]> {
    return this.http.get<AgentDocument[]>(
      `${this.base}/agent-portal/portfolio/${trademarkId}/documents`,
    );
  }

  requestRegistryDocuments(trademarkId: number): Observable<{ state: string }> {
    return this.http.post<{ state: string }>(`${this.base}/agent-portal/portfolio/${trademarkId}/registry-documents`, {});
  }

  registryDocumentsStatus(trademarkId: number): Observable<{ state: string }> {
    return this.http.get<{ state: string }>(`${this.base}/agent-portal/portfolio/${trademarkId}/registry-documents`);
  }

  uploadDocument(
    trademarkId: number,
    file: File,
    meta: { documentType?: string; notes?: string; documentDate?: string },
  ): Observable<AgentDocument> {
    const form = new FormData();
    form.append('file', file);
    if (meta.documentType) form.append('documentType', meta.documentType);
    if (meta.notes) form.append('notes', meta.notes);
    if (meta.documentDate) form.append('documentDate', meta.documentDate);
    return this.http.post<AgentDocument>(
      `${this.base}/agent-portal/portfolio/${trademarkId}/documents`,
      form,
    );
  }

  /**
   * Fetches the bytes rather than linking to them. These files sit outside every web-served
   * directory on purpose, so there is no URL to point an anchor at — the browser gets a blob.
   */
  // ── Deadlines ──────────────────────────────────────────────────────────

  getDeadlines(
    from?: string | null,
    to?: string | null,
  ): Observable<Deadline[]> {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<Deadline[]>(`${this.base}/agent-portal/deadlines`, {
      params,
    });
  }

  downloadUpcomingRenewalsExcel(
    from: string,
    to: string,
    includeDone: boolean,
  ): Observable<Blob> {
    return this.http.get(`${this.base}/agent-portal/reports/renewals.xlsx`, {
      params: { from, to, includeDone },
      responseType: 'blob',
    });
  }

  /**
   * The counts the sidenav badges show, as last fetched.
   *
   * Held here for the same reason as the profile: the rail shows them while the deadline screens
   * change them, and a "Done" on an overdue renewal should take the badge down without a reload.
   */
  private readonly deadlineCountsState = signal<DeadlineCounts | null>(null);
  readonly deadlineCounts = this.deadlineCountsState.asReadonly();

  /**
   * Re-reads the badge counts. Failure leaves the last counts in place - a badge is a hint, and
   * blanking it on a transient error would read as "nothing overdue".
   *
   * The window has to match the widest range of each view the badge points at, or the badge and
   * the screen it opens disagree: overdue reaches back {@link OVERDUE_RENEWAL_LOOKBACK_DAYS}, the
   * hearings badge only counts the coming week.
   */
  refreshDeadlineCounts(): void {
    const day = (offset: number) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return d.toISOString().slice(0, 10);
    };
    this.getDeadlines(
      day(-OVERDUE_RENEWAL_LOOKBACK_DAYS),
      day(HEARING_BADGE_DAYS),
    ).subscribe({
      next: (rows) => {
        const open = (rows ?? []).filter((d) => d.status === 'OPEN');
        this.deadlineCountsState.set({
          overdueRenewals: open.filter(
            (d) => d.deadlineType === 'RENEWAL' && d.daysUntilDue < 0,
          ).length,
          hearingsThisWeek: open.filter(
            (d) =>
              d.deadlineType === 'HEARING' &&
              d.daysUntilDue >= 0 &&
              d.daysUntilDue <= HEARING_BADGE_DAYS,
          ).length,
        });
      },
      error: () => {},
    });
  }

  /**
   * Marks a deadline done, waived or missed.
   *
   * A computed entry has no id yet, so it is identified by its derivedKey; the server turns it
   * into a row on first use.
   */
  setDeadlineStatus(
    target: { id?: number | null; derivedKey?: string | null },
    status: Deadline['status'],
  ): Observable<Deadline> {
    return this.http.patch<Deadline>(
      `${this.base}/agent-portal/deadlines/status`,
      {
        id: target.id ?? null,
        derivedKey: target.derivedKey ?? null,
        status,
      },
    );
  }

  // ── Reports ────────────────────────────────────────────────────────────

  previewSearchReport(
    query: string,
    tmClasses: number[] | null,
    searchType: 'startswith' | 'contains' | 'phonetic',
    page: number,
    size: 10 | 100 | 1000,
    statusBucket?: string,
  ): Observable<SearchReport> {
    let params = this.searchReportParams(query, tmClasses, searchType)
      .set('page', page)
      .set('size', size);
    if (statusBucket) params = params.set('statusBucket', statusBucket);
    return this.http.get<SearchReport>(
      `${this.base}/agent-portal/reports/search`,
      {
        params,
      },
    );
  }

  startPhoneticSearchRun(
    query: string,
    tmClasses: number[] | null,
    page: number,
    size: 10 | 100 | 1000,
    statusBucket?: string,
  ): Observable<SearchReport> {
    let params = this.searchReportParams(query, tmClasses, 'phonetic').set('page', page).set('size', size);
    if (statusBucket) params = params.set('statusBucket', statusBucket);
    return this.http.post<SearchReport>(`${this.base}/agent-portal/reports/phonetic-runs`, {}, { params });
  }

  getPhoneticSearchRun(
    runId: string,
    page: number,
    size: 10 | 100 | 1000,
    statusBucket?: string,
  ): Observable<SearchReport> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (statusBucket) params = params.set('statusBucket', statusBucket);
    return this.http.get<SearchReport>(`${this.base}/agent-portal/reports/phonetic-runs/${runId}`, { params });
  }

  downloadSearchReport(
    query: string,
    tmClasses: number[] | null,
    searchType: 'startswith' | 'contains' | 'phonetic',
    selectedIds: number[],
    clientName?: string | null,
  ): Observable<Blob> {
    let params = this.searchReportParams(
      query,
      tmClasses,
      searchType,
      selectedIds,
    );
    if (clientName) params = params.set('clientName', clientName);
    return this.http.get(`${this.base}/agent-portal/reports/search.pdf`, {
      params,
      responseType: 'blob',
    });
  }

  /**
   * Repeated `tmClasses` params, which is what Spring binds to a List<Integer>. No param at all
   * means every class — an empty one would bind to a list containing a blank and fail.
   */
  private searchReportParams(
    query: string,
    tmClasses?: number[] | null,
    searchType: 'startswith' | 'contains' | 'phonetic' = 'phonetic',
    selectedIds?: number[],
  ): HttpParams {
    let params = new HttpParams().set('q', query).set('searchType', searchType);
    for (const c of tmClasses ?? []) {
      params = params.append('tmClasses', String(c));
    }
    for (const id of selectedIds ?? [])
      params = params.append('selectedIds', String(id));
    return params;
  }

  /** Every row of the search as a spreadsheet — the PDF stops at a readable length. */
  downloadSearchReportExcel(
    query: string,
    tmClasses: number[] | null,
    searchType: 'startswith' | 'contains' | 'phonetic',
    selectedIds: number[],
  ): Observable<Blob> {
    return this.http.get(`${this.base}/agent-portal/reports/search.xlsx`, {
      params: this.searchReportParams(
        query,
        tmClasses,
        searchType,
        selectedIds,
      ),
      responseType: 'blob',
    });
  }

  getSearchResultArtwork(id: number): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/reports/search/${id}/artwork`,
      { responseType: 'blob' },
    );
  }

  downloadWatchReport(
    journalNo: number,
    tmClasses?: number[] | null,
  ): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/reports/watch/${journalNo}.pdf`,
      {
        params: this.tmClassParams(tmClasses),
        responseType: 'blob',
      },
    );
  }

  /** The same watch run as a spreadsheet, with both marks' goods and services. */
  downloadWatchReportExcel(
    journalNo: number,
    tmClasses?: number[] | null,
  ): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/reports/watch/${journalNo}.xlsx`,
      {
        params: this.tmClassParams(tmClasses),
        responseType: 'blob',
      },
    );
  }

  /** One mark's register record, as a spreadsheet. */
  exportTrademarkExcel(id: number): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/portfolio/${id}/export/excel`,
      { responseType: 'blob' },
    );
  }

  /** One mark's register record on the firm's letterhead. */
  exportTrademarkPdf(id: number): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/reports/trademark/${id}.pdf`,
      { responseType: 'blob' },
    );
  }

  /**
   * A mark's artwork in a browser-drawable format (JPEG 2000 is transcoded server-side). Fetched as
   * a blob because the endpoint needs the auth header an <img src> cannot send. 404s when absent.
   */
  getTrademarkArtwork(id: number): Observable<Blob> {
    return this.http.get(`${this.base}/agent-portal/portfolio/${id}/artwork`, {
      responseType: 'blob',
    });
  }

  // ── Report branding ────────────────────────────────────────────────────

  updateBranding(branding: Partial<AgentBranding>): Observable<AgentBranding> {
    return this.http
      .put<AgentBranding>(`${this.base}/agent-portal/branding`, branding)
      .pipe(
        tap((saved) => this.profileState.update((profile) => (profile ? { ...profile, ...saved } : profile))),
      );
  }

  uploadLogo(file: File): Observable<{ hasLogo: boolean }> {
    const form = new FormData();
    form.append('file', file);
    return this.http
      .post<{ hasLogo: boolean }>(`${this.base}/agent-portal/branding/logo`, form)
      .pipe(
        tap(({ hasLogo }) => this.profileState.update((profile) => (profile ? { ...profile, hasLogo } : profile))),
      );
  }

  removeLogo(): Observable<void> {
    return this.http
      .delete<void>(`${this.base}/agent-portal/branding/logo`)
      .pipe(tap(() => this.profileState.update((profile) => (profile ? { ...profile, hasLogo: false } : profile))));
  }

  /** The stored logo, for the profile preview. Streamed — there is no static URL for it. */
  getLogo(): Observable<Blob> {
    return this.http.get(`${this.base}/agent-portal/branding/logo`, {
      responseType: 'blob',
    });
  }

  // ── Document library (portfolio-wide) ──────────────────────────────────
  //
  // Distinct from listDocuments above, which answers "what is attached to this mark". The library
  // spans every mark, which is what an agent actually needs when they know the document but not
  // which application it was filed against.

  getDocumentLibrary(
    options: {
      type?: string | null;
      clientRef?: string | null;
      q?: string | null;
      page?: number;
      size?: number;
    } = {},
  ): Observable<AgentDocumentLibraryPage> {
    let params = new HttpParams()
      .set('page', String(options.page ?? 0))
      .set('size', String(options.size ?? 25));
    if (options.type) params = params.set('type', options.type);
    if (options.clientRef) params = params.set('clientRef', options.clientRef);
    if (options.q) params = params.set('q', options.q);
    return this.http.get<AgentDocumentLibraryPage>(
      `${this.base}/agent-portal/documents`,
      { params },
    );
  }

  getDocumentLibrarySummary(): Observable<AgentDocumentLibrarySummary> {
    return this.http.get<AgentDocumentLibrarySummary>(
      `${this.base}/agent-portal/documents/summary`,
    );
  }

  uploadDocuments(
    trademarkId: number,
    files: File[],
    meta: { documentType?: string; notes?: string },
  ): Observable<AgentBulkUploadResult> {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    if (meta.documentType) form.append('documentType', meta.documentType);
    if (meta.notes) form.append('notes', meta.notes);
    return this.http.post<AgentBulkUploadResult>(
      `${this.base}/agent-portal/portfolio/${trademarkId}/documents/bulk`,
      form,
    );
  }

  reclassifyDocument(
    documentId: number,
    documentType: string,
  ): Observable<AgentDocument> {
    return this.http.patch<AgentDocument>(
      `${this.base}/agent-portal/documents/${documentId}/type`,
      { documentType },
    );
  }

  downloadDocument(documentId: number): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/documents/${documentId}/download`,
      { responseType: 'blob' },
    );
  }

  deleteDocument(documentId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/agent-portal/documents/${documentId}`,
    );
  }

  // ── Registry sync & agent notes ──────────────────────────────────────────

  /**
   * Asks the registry for the latest on one mark. Returns the queue state — the fetch is served
   * asynchronously, so the caller re-loads to see the result rather than blocking on it.
   */
  refreshFromRegistry(trademarkId: number): Observable<{ state: string }> {
    return this.http.post<{ state: string }>(
      `${this.base}/agent-portal/portfolio/${trademarkId}/refresh`,
      {},
    );
  }

  /** Updates the agent's private notes for a mark. Allowed whatever the mark's provenance. */
  updatePortfolioLink(
    trademarkId: number,
    updates: {
      agentNotes?: string;
      clientReference?: string;
      customFields?: Record<string, string | null>;
    },
  ): Observable<Record<string, unknown>> {
    return this.http.patch<Record<string, unknown>>(
      `${this.base}/agent-portal/portfolio/${trademarkId}/link`,
      updates,
    );
  }

  // ── Custom fields ────────────────────────────────────────────────────────

  /**
   * The firm's own portfolio schema — the spreadsheet columns our trademark model has no home for.
   *
   * Every firm's set is different and unrelated to every other firm's, so this is fetched per
   * session rather than being anything shared or cached globally.
   */
  getCustomFields(): Observable<AgentCustomField[]> {
    return this.http.get<AgentCustomField[]>(
      `${this.base}/agent-portal/custom-fields`,
    );
  }

  createCustomField(
    label: string,
    dataType = 'TEXT',
  ): Observable<AgentCustomField> {
    return this.http.post<AgentCustomField>(
      `${this.base}/agent-portal/custom-fields`,
      { label, dataType },
    );
  }

  /** Label, type, order and grid visibility. The key is immutable — values are stored under it. */
  updateCustomField(
    fieldId: number,
    updates: {
      label?: string;
      dataType?: string;
      displayOrder?: number;
      showInList?: boolean;
    },
  ): Observable<AgentCustomField> {
    return this.http.patch<AgentCustomField>(
      `${this.base}/agent-portal/custom-fields/${fieldId}`,
      updates,
    );
  }

  /** Soft — values stay on every mark, so this is recoverable by re-creating the field. */
  deleteCustomField(fieldId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/agent-portal/custom-fields/${fieldId}`,
    );
  }

  /** Folds one field's values into another across every mark, then retires the source. */
  mergeCustomField(
    fieldId: number,
    targetId: number,
  ): Observable<{ movedValues: number }> {
    return this.http.post<{ movedValues: number }>(
      `${this.base}/agent-portal/custom-fields/${fieldId}/merge-into/${targetId}`,
      {},
    );
  }

  // ── Journal watch ────────────────────────────────────────────────────────

  /** Journal issues available to check, newest first. */
  getWatchJournals(limit = 2000): Observable<number[]> {
    return this.http.get<number[]>(
      `${this.base}/agent-portal/watch/journals?limit=${limit}`,
    );
  }

  getJournalSummaries(
    page = 0,
    size = 20,
    journalNo?: number,
  ): Observable<HttpResponse<AgentJournalSummary[]>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (journalNo != null) params = params.set('journalNo', journalNo);
    return this.http.get<AgentJournalSummary[]>(
      `${this.base}/agent-portal/watch/journal-summaries`,
      { params, observe: 'response' },
    );
  }

  /** Published rows in this issue whose application numbers are linked to the caller's portfolio. */
  getPortfolioPublications(
    journalNo: number,
    page = 0,
    size = 20,
  ): Observable<HttpResponse<ITrademark[]>> {
    return this.http.get<ITrademark[]>(
      `${this.base}/agent-portal/watch/journals/${journalNo}/portfolio-publications`,
      { params: { page, size }, observe: 'response' },
    );
  }

  getPortfolioLinks(
    applicationNos: number[],
  ): Observable<Record<string, number>> {
    let params = new HttpParams();
    for (const applicationNo of applicationNos)
      params = params.append('applicationNos', applicationNo);
    return this.http.get<Record<string, number>>(
      `${this.base}/agent-portal/watch/portfolio-links`,
      { params },
    );
  }

  /** Saved journal-watch results. This reads the shared conflict history and never recomputes. */
  getJournalWatchHistory(journalNo: number): Observable<AgentJournalConflict[]> {
    return this.http.get<AgentJournalConflict[]>(
      `${this.base}/agent-portal/watch/journals/${journalNo}/conflicts`,
    );
  }

  exportJournalTrademarkExcel(id: number): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/watch/journal/marks/${id}/export/excel`,
      { responseType: 'blob' },
    );
  }

  exportJournalTrademarkPdf(id: number): Observable<Blob> {
    return this.http.get(
      `${this.base}/agent-portal/watch/journal/marks/${id}/export/pdf`,
      { responseType: 'blob' },
    );
  }

  /**
   * Scores the portfolio against one journal issue. `tmClasses` confines the check to those NICE
   * classes; empty or omitted checks every class.
   */
  runJournalWatch(
    journalNo: number,
    tmClasses?: number[] | null,
    page = 0,
    size = 20,
    riskLevel?: 'HIGH' | 'MEDIUM' | 'LOW',
  ): Observable<AgentJournalWatchResult> {
    let params = this.tmClassParams(tmClasses)
      .set('page', page)
      .set('size', size);
    if (riskLevel) params = params.set('riskLevel', riskLevel);
    return this.http.post<AgentJournalWatchResult>(
      `${this.base}/agent-portal/watch/journals/${journalNo}`,
      {},
      { params },
    );
  }

  /** Queues the expensive comparison and returns immediately with a durable run id. */
  startJournalWatchRun(
    journalNo: number,
    tmClasses?: number[] | null,
  ): Observable<AgentJournalWatchResult> {
    return this.http.post<AgentJournalWatchResult>(
      `${this.base}/agent-portal/watch/journals/${journalNo}/runs`,
      {},
      { params: this.tmClassParams(tmClasses) },
    );
  }

  /** Reads persisted matches only; this is inexpensive even while the worker is still scanning. */
  getJournalWatchRun(
    runId: number,
    page = 0,
    size = 20,
    riskLevel?: 'HIGH' | 'MEDIUM' | 'LOW',
  ): Observable<AgentJournalWatchResult> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (riskLevel) params = params.set('riskLevel', riskLevel);
    return this.http.get<AgentJournalWatchResult>(
      `${this.base}/agent-portal/watch/runs/${runId}`,
      { params },
    );
  }

  retryJournalWatchRun(runId: number): Observable<void> {
    return this.http.post<void>(`${this.base}/agent-portal/watch/runs/${runId}/retry`, {});
  }

  /** Repeated `tmClasses` params — what Spring binds to a `List<Integer>`. No param means all classes. */
  private tmClassParams(tmClasses?: number[] | null): HttpParams {
    let params = new HttpParams();
    for (const c of tmClasses ?? []) {
      params = params.append('tmClasses', String(c));
    }
    return params;
  }

  // ── Discovery: find and claim marks already in our data ──────────────────

  /** Type-ahead over the agent-name directory. */
  searchPublicAgentPreview(q: string): Observable<AgentHomeDirectoryEntry[]> {
    return this.http.get<AgentHomeDirectoryEntry[]>(
      `${this.base}/agent-portal/public/discover/agents`,
      { params: { q } },
    );
  }

  previewPublicAgentPortfolio(
    agentName: string,
  ): Observable<AgentHomePortfolioPreview> {
    return this.http.get<AgentHomePortfolioPreview>(
      `${this.base}/agent-portal/public/discover/portfolio-preview`,
      { params: { agentName } },
    );
  }

  previewPublicAgentRenewals(
    agentName: string,
  ): Observable<AgentHomeRenewalPreview> {
    return this.http.get<AgentHomeRenewalPreview>(
      `${this.base}/agent-portal/public/discover/renewal-preview`,
      { params: { agentName } },
    );
  }

  livePublicAgentSnapshots(): Observable<AgentHomeLiveSnapshot[]> {
    return this.http.get<AgentHomeLiveSnapshot[]>(
      `${this.base}/agent-portal/public/live-portfolio-snapshots`,
    );
  }

  searchAgents(q: string, limit = 20): Observable<AgentDirectoryEntry[]> {
    return this.http.get<AgentDirectoryEntry[]>(
      `${this.base}/agent-portal/discover/agents?q=${encodeURIComponent(q)}&limit=${limit}`,
    );
  }

  searchAgentAddresses(
    q: string,
    limit = 20,
  ): Observable<AgentDirectoryEntry[]> {
    return this.http.get<AgentDirectoryEntry[]>(
      `${this.base}/agent-portal/discover/agent-addresses`,
      {
        params: { q, limit },
      },
    );
  }

  searchProprietors(
    q: string,
    limit = 20,
  ): Observable<ProprietorDirectoryEntry[]> {
    return this.http.get<ProprietorDirectoryEntry[]>(
      `${this.base}/agent-portal/discover/proprietors`,
      {
        params: { q, limit },
      },
    );
  }

  claimProprietorTrademarks(
    request: AgentClaimRequest,
  ): Observable<AgentClaimResult> {
    return this.http.post<AgentClaimResult>(
      `${this.base}/agent-portal/discover/proprietor-claim`,
      request,
    );
  }

  /** The marks filed under one exact agent name. */
  discoverTrademarks(
    agentName: string,
    page = 0,
    size = 100,
  ): Observable<HttpResponse<AgentPortfolioTrademark[]>> {
    return this.http.get<AgentPortfolioTrademark[]>(
      `${this.base}/agent-portal/discover/trademarks?agentName=${encodeURIComponent(agentName)}&page=${page}&size=${size}`,
      { observe: 'response' },
    );
  }

  /** Links the selected marks into the caller's portfolio. */
  claimTrademarks(request: AgentClaimRequest): Observable<AgentClaimResult> {
    return this.http.post<AgentClaimResult>(
      `${this.base}/agent-portal/discover/claim`,
      request,
    );
  }

  /** The portfolio as a spreadsheet, narrowed and ordered as the listing is. No query = everything. */
  exportPortfolioExcel(query: AgentPortfolioQuery = {}): Observable<Blob> {
    return this.http.get(`${this.base}/agent-portal/portfolio/export/excel`, {
      params: this.portfolioParams(query),
      responseType: 'blob',
    });
  }

  /**
   * The portfolio PDF, now on the firm's letterhead.
   *
   * Repointed from /portfolio/export/pdf to the branded report. The old endpoint produced an
   * unbranded table with a dark grey header — fine as an internal export, not something to send a
   * client. It is left on the server for now so nothing that still calls it breaks.
   */
  exportPortfolioPdf(query: AgentPortfolioQuery = {}): Observable<Blob> {
    return this.http.get(`${this.base}/agent-portal/reports/portfolio.pdf`, {
      params: this.portfolioParams(query),
      responseType: 'blob',
    });
  }

  // ── Competitor watch ─────────────────────────────────────────────────────
  //
  // Firms are chosen from the same directory as onboarding (searchAgents above), so a watched name
  // is always one that actually appears on the register.

  getCompetitorWatches(): Observable<CompetitorWatch[]> {
    return this.http.get<CompetitorWatch[]>(
      `${this.base}/agent-portal/competitors`,
    );
  }

  /** Adds several at once - a firm often files under more than one spelling. */
  addCompetitorWatches(names: string[]): Observable<CompetitorAddResult> {
    return this.http.post<CompetitorAddResult>(
      `${this.base}/agent-portal/competitors`,
      { names },
    );
  }

  removeCompetitorWatch(watchId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/agent-portal/competitors/${watchId}`,
    );
  }

  getCompetitorFeed(page = 0, size = 25): Observable<CompetitorFeedPage> {
    return this.http.get<CompetitorFeedPage>(
      `${this.base}/agent-portal/competitors/feed?page=${page}&size=${size}`,
    );
  }

  markCompetitorFeedSeen(): Observable<{ cleared: number }> {
    return this.http.post<{ cleared: number }>(
      `${this.base}/agent-portal/competitors/feed/seen`,
      {},
    );
  }

  // Phase 2 — Agent public profile
  getPublicAgentProfile(agentCode: string): Observable<AgentPublicProfile> {
    return this.http.get<AgentPublicProfile>(
      `${this.base}/agent-portal/public/${agentCode}`,
    );
  }
}
