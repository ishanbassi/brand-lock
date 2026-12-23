import { NgTemplateOutlet, PercentPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { distinctUntilChanged, forkJoin, map } from 'rxjs';
import { ApplicationConfigService } from '../../core/config/application-config.service';
import { AdminOutreachHistoryComponent } from './admin-outreach-history.component';
import { OutreachPaginationComponent } from './outreach-pagination.component';

interface OutreachStatus {
  enabled: boolean;
  portfolioAlertsEnabled: boolean;
  dailyLimit: number;
  accepted: number;
  needsReview: number;
  previewLoads: number;
  optOuts: number;
  registrations: number;
}

type SendingSettings = Pick<OutreachStatus, 'enabled' | 'portfolioAlertsEnabled' | 'dailyLimit'>;

interface TopicSetting {
  topic: string;
  enabled: boolean;
  sendLimit: number;
  minuteLimit: number | null;
}

interface Contact { id: number; name: string; code: string; email: string; }
interface Variant { nameNormalized: string; addressKey: string | null; }
interface Candidate { variant: Variant; displayName: string; address: string | null; markCount: number; evidence: string; }
interface Review {
  agentId: number;
  name: string;
  code: string;
  email: string;
  sharedMailbox: boolean;
  reviewed: boolean;
  confirmed: Variant[];
  candidates: Candidate[];
  moreCandidates: boolean;
}
type ConflictSendResult = 'CONTACT_NOT_FOUND' | 'REVIEW_REQUIRED' | 'NOT_ELIGIBLE' | 'NO_CONFLICT' | 'ACCEPTED' | 'DELIVERY_UNCONFIRMED' | 'PREPARATION_FAILED';

function variantKey(variant: Variant): string {
  return JSON.stringify([variant.nameNormalized, variant.addressKey]);
}

@Component({
  selector: 'app-admin-outreach-updates',
  standalone: true,
  imports: [NgTemplateOutlet, PercentPipe, RouterLink, AdminOutreachHistoryComponent, OutreachPaginationComponent],
  templateUrl: './admin-outreach-updates.component.html',
  styleUrl: './admin-outreach-updates.component.scss',
})
export class AdminOutreachUpdatesComponent {
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly root = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach/digest');
  private readonly reviewHeading = viewChild<ElementRef<HTMLElement>>('reviewHeading');
  private readonly contactHeading = viewChild<ElementRef<HTMLElement>>('contactHeading');
  private reviewVersion = 0;
  private directoryVersion = 0;
  private sampleVersion = 0;
  private readonly knownCandidates = new Map<string, Candidate>();
  private readonly selected = signal<Variant[]>([]);
  private readonly savedKeys = computed(() => new Set(this.review()?.confirmed.map(variantKey)));
  private readonly selectedKeys = computed(() => new Set(this.selected().map(variantKey)));
  protected readonly pageSize = 20;
  protected readonly candidatePageSize = 8;
  protected readonly status = signal<OutreachStatus | null>(null);
  protected readonly topicSettings = signal<TopicSetting[]>([]);
  protected readonly contacts = signal<Contact[]>([]);
  protected readonly contactId = signal<number | null>(null);
  protected readonly activeView = signal<'reviews' | 'history' | 'settings'>('reviews');
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly query = signal('');
  protected readonly variantQuery = signal('');
  protected readonly review = signal<Review | null>(null);
  protected readonly candidatePage = signal(1);
  protected readonly statusError = signal('');
  protected readonly directoryError = signal('');
  protected readonly contactError = signal('');
  protected readonly addedContact = signal<Contact | null>(null);
  protected readonly addingContact = signal(false);
  protected readonly reviewError = signal('');
  protected readonly reviewMessage = signal('');
  protected readonly sampleMessage = signal('');
  protected readonly busyStatus = signal(false);
  protected readonly busyReview = signal(false);
  protected readonly busySave = signal(false);
  protected readonly busyContacts = signal(false);
  protected readonly busySample = signal(false);
  protected readonly busyConflictSend = signal(false);
  protected readonly conflictSendMessage = signal('');
  protected readonly sample = signal<{ subject: string; url: SafeResourceUrl } | null>(null);
  protected readonly selectedCount = computed(() => this.selected().length);
  protected readonly hasChanges = computed(() =>
    this.selectedCount() !== this.savedKeys().size || this.selected().some(variant => !this.savedKeys().has(variantKey(variant))),
  );
  protected readonly suggestions = computed(() =>
    this.review()?.candidates.filter(candidate => !this.savedKeys().has(variantKey(candidate.variant))) ?? [],
  );
  protected readonly selectedRows = computed(() => {
    const currentKeys = new Set(this.suggestions().map(candidate => variantKey(candidate.variant)));
    const keys = new Set([...this.savedKeys(), ...[...this.selectedKeys()].filter(key => !currentKeys.has(key))]);
    return [...keys].map(key => this.knownCandidates.get(key)).filter(candidate => candidate !== undefined);
  });
  protected readonly visibleSuggestions = computed(() => {
    const start = (this.candidatePage() - 1) * this.candidatePageSize;
    return this.suggestions().slice(start, start + this.candidatePageSize);
  });
  protected readonly topics = [
    { key: 'NEW_FILINGS', label: 'New filings', personalized: false },
    { key: 'NEW_JOURNAL', label: 'New journal issue', personalized: false },
    { key: 'CONFLICTS', label: 'Potential conflicts', personalized: true },
    { key: 'RENEWALS', label: 'Upcoming renewals', personalized: true },
    { key: 'HEARINGS', label: 'Upcoming hearings', personalized: true },
  ];

  constructor() {
    this.route.queryParamMap.pipe(
      map(params => {
        const id = Number(params.get('contact'));
        const page = Math.floor(Number(params.get('page'))) || 1;
        const view = params.get('view');
        return {
          view: view === 'history' || view === 'settings' ? view : 'reviews',
          id: Number.isSafeInteger(id) && id > 0 ? id : null,
          page: Math.max(1, Math.min(1_000_001, page)),
          query: (params.get('q') ?? '').trim().slice(0, 200),
        } as const;
      }),
      distinctUntilChanged((a, b) => a.view === b.view && a.id === b.id && a.page === b.page && a.query === b.query),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => {
      const id = state.view === 'reviews' ? state.id : null;
      const wasReviewing = this.contactId() !== null;
      const changedContact = this.contactId() !== id;
      this.activeView.set(state.view);
      this.contactId.set(id);
      this.page.set(state.page);
      this.query.set(state.query);
      if (changedContact) this.resetReview();
      if (state.view === 'settings' && !this.status() && !this.busyStatus()) this.loadStatus();
      if (state.view !== 'reviews') return;
      if (id === null) {
        this.loadContacts();
        if (wasReviewing) afterNextRender(() => this.contactHeading()?.nativeElement.focus(), { injector: this.injector });
      } else if (changedContact) {
        this.searchVariants('');
        afterNextRender(() => this.reviewHeading()?.nativeElement.focus(), { injector: this.injector });
      }
    });
  }

  protected loadStatus(): void {
    this.busyStatus.set(true);
    this.statusError.set('');
    forkJoin({
      status: this.http.get<OutreachStatus>(`${this.root}/status`),
      topics: this.http.get<TopicSetting[]>(`${this.root}/settings/topics`),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ status, topics }) => { this.status.set(status); this.topicSettings.set(topics); this.busyStatus.set(false); },
      error: () => { this.statusError.set('Could not load the campaign status.'); this.busyStatus.set(false); },
    });
  }

  protected saveSendingSettings(settings: Partial<SendingSettings>): void {
    if (this.busyStatus()) return;
    this.busyStatus.set(true);
    this.statusError.set('');
    this.http.put<OutreachStatus>(`${this.root}/settings`, settings).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: status => { this.status.set(status); this.busyStatus.set(false); },
      error: () => { this.statusError.set('Could not save the sending setting.'); this.busyStatus.set(false); },
    });
  }

  protected topicLabel(topic: string): string {
    return this.topics.find(entry => entry.key === topic)?.label ?? topic;
  }

  protected saveTopicBudget(topic: string, form: HTMLFormElement): void {
    const data = new FormData(form);
    const sendLimit = Number(data.get('sendLimit'));
    const minuteLimit = data.has('minuteLimit') ? Number(data.get('minuteLimit')) : null;
    this.saveTopicSetting(topic, { sendLimit, minuteLimit });
  }

  protected saveTopicSetting(topic: string, settings: Partial<Omit<TopicSetting, 'topic'>>): void {
    if (this.busyStatus()) return;
    this.busyStatus.set(true);
    this.statusError.set('');
    this.http.put<TopicSetting>(`${this.root}/settings/topics/${topic}`, settings).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.topicSettings.update(rows => rows.map(row => row.topic === updated.topic ? updated : row));
        this.busyStatus.set(false);
      },
      error: () => { this.statusError.set(`Could not save the settings for ${this.topicLabel(topic).toLowerCase()}.`); this.busyStatus.set(false); },
    });
  }

  protected searchContacts(term: string): void {
    const query = term.trim();
    if (query === this.query() && this.page() === 1) { this.loadContacts(); return; }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: query || null, page: null },
      queryParamsHandling: 'merge',
    });
  }

  protected changePage(page: number, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  protected addContact(form: HTMLFormElement): void {
    if (this.addingContact()) return;
    const contact = Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, String(value).trim()]));
    this.contactError.set('');
    this.addedContact.set(null);
    this.addingContact.set(true);
    this.http.post<Contact>(`${this.root}/contacts`, contact).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: added => {
        form.reset();
        this.addedContact.set(added);
        this.addingContact.set(false);
        this.loadContacts();
      },
      error: (error: HttpErrorResponse) => {
        this.contactError.set(error.status === 409
          ? 'This email is already on an agent record or has unsubscribed from outreach.'
          : error.status === 400 ? 'Check the name, email address, and field lengths.' : 'Could not add the contact. Try again.');
        this.addingContact.set(false);
      },
    });
  }

  protected loadContacts(): void {
    const version = ++this.directoryVersion;
    const page = this.page();
    this.busyContacts.set(true);
    this.directoryError.set('');
    this.http.get<Contact[]>(`${this.root}/contacts`, {
      params: { page: page - 1, search: this.query() },
      observe: 'response',
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (version !== this.directoryVersion) return;
        const contacts = response.body ?? [];
        const total = Number(response.headers.get('X-Total-Count') ?? ((page - 1) * this.pageSize + contacts.length));
        const last = Math.max(1, Math.ceil(total / this.pageSize));
        if (page > last) { this.changePage(last, true); return; }
        this.contacts.set(contacts.slice(0, this.pageSize));
        this.total.set(total);
        this.busyContacts.set(false);
      },
      error: () => {
        if (version !== this.directoryVersion) return;
        this.directoryError.set('Could not load the contact directory.');
        this.busyContacts.set(false);
      },
    });
  }

  protected searchVariants(term: string): void {
    const id = this.contactId();
    if (id === null) return;
    const version = ++this.reviewVersion;
    const firstLoad = this.review() === null;
    this.busyReview.set(true);
    this.reviewError.set('');
    this.reviewMessage.set('');
    this.http.get<Review>(`${this.root}/contacts/${id}`, {
      params: { search: term.trim() },
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: review => {
        if (version !== this.reviewVersion) return;
        this.setReview(review, firstLoad);
        this.variantQuery.set(term.trim());
        this.busyReview.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (version !== this.reviewVersion) return;
        this.reviewError.set(error.status === 404 ? 'This contact is no longer available.' : 'Could not load registry matches. Try again.');
        this.busyReview.set(false);
      },
    });
  }

  protected key = variantKey;

  protected isSelected(variant: Variant): boolean { return this.selectedKeys().has(variantKey(variant)); }

  protected includedLabel(variant: Variant): string {
    if (this.savedKeys().has(variantKey(variant))) {
      if (!this.isSelected(variant)) return 'Removal pending';
      return this.review()?.reviewed ? 'Reviewed and included' : 'Included by attorney code';
    }
    return this.isSelected(variant) ? 'Addition pending' : '';
  }

  protected toggleVariant(variant: Variant): void {
    if (this.busyConflictSend()) return;
    this.reviewMessage.set('');
    this.conflictSendMessage.set('');
    this.selected.update(values => this.isSelected(variant)
      ? values.filter(value => variantKey(value) !== variantKey(variant))
      : [...values, variant]);
  }

  protected saveVariants(): void {
    const id = this.contactId();
    if (!this.review() || id === null || this.busyConflictSend()) return;
    const version = ++this.reviewVersion;
    this.busySave.set(true);
    this.reviewError.set('');
    this.reviewMessage.set('');
    this.conflictSendMessage.set('');
    this.resetSample();
    const selected = this.selected();
    this.http.put<Review>(`${this.root}/contacts/${id}`, { variants: selected })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: review => {
          if (version !== this.reviewVersion) return;
          const confirmed = new Set(review.confirmed.map(variantKey));
          if (!review.reviewed || confirmed.size !== selected.length || selected.some(variant => !confirmed.has(variantKey(variant)))) {
            this.reviewError.set('The saved portfolio could not be verified. Your selections are still shown; please try again.');
            this.busySave.set(false);
            return;
          }
          this.setReview(review, true);
          this.variantQuery.set('');
          this.reviewMessage.set(review.confirmed.length ? 'Portfolio review saved.' : 'Saved without portfolio alerts. General registry updates remain eligible.');
          this.busySave.set(false);
        },
        error: (error: HttpErrorResponse) => {
          if (version !== this.reviewVersion) return;
          this.reviewError.set(error.status === 400
            ? 'A selected variant is no longer valid. Check the published names and addresses, then try again.'
            : 'Could not save the portfolio review. Try again.');
          this.busySave.set(false);
        },
      });
  }

  protected sendConflictEmail(): void {
    const id = this.contactId();
    const review = this.review();
    if (id === null || !review?.reviewed || !review.confirmed.length || this.hasChanges() || this.busyConflictSend()) return;
    this.conflictSendMessage.set('');
    this.busyConflictSend.set(true);
    this.http.post<ConflictSendResult>(`${this.root}/contacts/${id}/conflict-email`, {})
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          if (this.contactId() !== id) return;
          const messages: Record<ConflictSendResult, string> = {
            ACCEPTED: 'Conflict email accepted by the mail server.',
            DELIVERY_UNCONFIRMED: 'Delivery could not be confirmed. Check outreach history before trying again.',
            PREPARATION_FAILED: 'The email could not be prepared. Try again later.',
            NO_CONFLICT: 'No eligible new conflicts were found for this portfolio.',
            NOT_ELIGIBLE: 'This contact cannot receive a conflict email right now. Check sending settings, limits, recipient timing, and previous sends.',
            REVIEW_REQUIRED: 'Save a valid portfolio review before sending.',
            CONTACT_NOT_FOUND: 'This contact is no longer available.',
          };
          this.conflictSendMessage.set(messages[result] ?? 'Could not determine the send result. Check outreach history.');
          this.busyConflictSend.set(false);
        },
        error: () => {
          if (this.contactId() !== id) return;
          this.conflictSendMessage.set('The result could not be confirmed. Check outreach history before trying again.');
          this.busyConflictSend.set(false);
        },
      });
  }

  protected showSample(topic: string): void {
    const id = this.contactId();
    if (id === null) return;
    this.resetSample();
    const version = this.sampleVersion;
    this.busySample.set(true);
    this.http.get<{ subject: string; html: string }>(`${this.root}/contacts/${id}/sample`, { params: { topic } })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          if (version !== this.sampleVersion) return;
          this.sample.set({
            subject: result.subject,
            url: this.sanitizer.bypassSecurityTrustResourceUrl('data:text/html;charset=utf-8,' + encodeURIComponent(result.html)),
          });
          this.busySample.set(false);
        },
        error: (error: HttpErrorResponse) => {
          if (version !== this.sampleVersion) return;
          this.sampleMessage.set(error.status === 404 ? 'No current entries for this topic and contact.' : 'Could not load the email preview.');
          this.busySample.set(false);
        },
      });
  }

  private setReview(review: Review, resetSelection: boolean): void {
    if (resetSelection) {
      this.knownCandidates.clear();
      this.selected.set(review.confirmed);
    }
    review.candidates.forEach(candidate => this.knownCandidates.set(variantKey(candidate.variant), candidate));
    this.review.set(review);
    this.candidatePage.set(1);
  }

  private resetReview(): void {
    this.reviewVersion++;
    this.knownCandidates.clear();
    this.review.set(null);
    this.selected.set([]);
    this.variantQuery.set('');
    this.reviewError.set('');
    this.reviewMessage.set('');
    this.busyReview.set(false);
    this.busySave.set(false);
    this.busyConflictSend.set(false);
    this.conflictSendMessage.set('');
    this.resetSample();
  }

  private resetSample(): void {
    this.sampleVersion++;
    this.sample.set(null);
    this.sampleMessage.set('');
    this.busySample.set(false);
  }
}
