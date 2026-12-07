import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApplicationConfigService } from '../../core/config/application-config.service';

interface OutreachStatus {
  enabled: boolean;
  accepted: number;
  needsReview: number;
  previewLoads: number;
  optOuts: number;
  registrations: number;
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
  confirmed: Variant[];
  candidates: Candidate[];
}

@Component({
  selector: 'app-admin-outreach-updates',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-outreach-updates.component.html',
  styleUrl: './admin-outreach-updates.component.scss',
})
export class AdminOutreachUpdatesComponent {
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly root = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach/digest');
  private reviewVersion = 0;
  private pageVersion = 0;
  private search = '';
  private selectedContact: number | null = null;
  readonly pageSize = 20;
  readonly status = signal<OutreachStatus | null>(null);
  readonly contacts = signal<Contact[]>([]);
  readonly page = signal(0);
  readonly moreContacts = signal(false);
  readonly review = signal<Review | null>(null);
  readonly selected = signal<Variant[]>([]);
  readonly statusError = signal('');
  readonly directoryMessage = signal('');
  readonly reviewMessage = signal('');
  readonly busyStatus = signal(false);
  readonly busyReview = signal(false);
  readonly busyContacts = signal(false);
  readonly sample = signal<{ subject: string; url: SafeResourceUrl } | null>(null);
  readonly topics = [
    { key: 'NEW_FILINGS', label: 'New filings' },
    { key: 'NEW_JOURNAL', label: 'New journal issue' },
    { key: 'CONFLICTS', label: 'Potential conflicts' },
    { key: 'RENEWALS', label: 'Upcoming renewals' },
    { key: 'HEARINGS', label: 'Upcoming hearings' },
  ];

  constructor() {
    this.http.get<OutreachStatus>(`${this.root}/status`).subscribe({
      next: status => this.status.set(status),
      error: () => this.statusError.set('Could not load the campaign status.'),
    });
    this.loadContacts(0);
  }

  setEnabled(enabled: boolean): void {
    if (this.busyStatus()) return;
    this.busyStatus.set(true);
    this.statusError.set('');
    this.http.put<OutreachStatus>(`${this.root}/settings`, { enabled }).subscribe({
      next: status => { this.status.set(status); this.busyStatus.set(false); },
      error: () => { this.statusError.set('Could not save the sending setting.'); this.busyStatus.set(false); },
    });
  }

  searchContacts(term: string): void {
    this.search = term.trim();
    this.loadContacts(0);
  }

  loadContacts(page: number): void {
    const version = ++this.pageVersion;
    this.busyContacts.set(true);
    this.directoryMessage.set('');
    this.http.get<Contact[]>(`${this.root}/contacts`, { params: { page, search: this.search } }).subscribe({
      next: contacts => {
        if (version !== this.pageVersion) return;
        this.page.set(page);
        this.contacts.set(contacts.slice(0, this.pageSize));
        this.moreContacts.set(contacts.length > this.pageSize);
        this.busyContacts.set(false);
        if (!contacts.length) this.directoryMessage.set('No IP Mitra contacts found.');
      },
      error: () => {
        if (version !== this.pageVersion) return;
        this.directoryMessage.set('Could not load IP Mitra contacts.');
        this.busyContacts.set(false);
      },
    });
  }

  openContact(contact: Contact): void {
    this.selectedContact = contact.id;
    this.review.set(null);
    this.selected.set([]);
    this.sample.set(null);
    this.searchVariants('');
  }

  searchVariants(search: string): void {
    if (this.selectedContact === null) return;
    const version = ++this.reviewVersion;
    const hasSelection = this.review() !== null;
    this.busyReview.set(true);
    this.reviewMessage.set('');
    this.http.get<Review>(`${this.root}/contacts/${this.selectedContact}`, { params: { search: search.trim() } }).subscribe({
      next: review => {
        if (version !== this.reviewVersion) return;
        this.review.set(review);
        if (!hasSelection) this.selected.set(review.confirmed);
        this.busyReview.set(false);
      },
      error: () => this.reviewFailure(version, 'Could not find registry variants.'),
    });
  }

  isSelected(variant: Variant): boolean {
    return this.selected().some(value => this.sameVariant(value, variant));
  }

  visibleCandidates(review: Review): Candidate[] {
    const additional = this.selected().filter(variant =>
      !review.candidates.some(candidate => this.sameVariant(candidate.variant, variant))
    );
    return [...additional.map(variant => ({
      variant, displayName: variant.nameNormalized, address: variant.addressKey, markCount: 0, evidence: 'Selected',
    })), ...review.candidates];
  }

  toggleVariant(variant: Variant): void {
    this.selected.update(values => this.isSelected(variant)
      ? values.filter(value => !this.sameVariant(value, variant))
      : [...values, variant]);
  }

  saveVariants(): void {
    if (!this.review()) return;
    const version = ++this.reviewVersion;
    this.busyReview.set(true);
    this.reviewMessage.set('');
    this.http.put<Review>(`${this.root}/contacts/${this.review()!.agentId}`, { variants: this.selected() }).subscribe({
      next: review => {
        if (version !== this.reviewVersion) return;
        this.review.set(review);
        this.selected.set(review.confirmed);
        this.reviewMessage.set('Portfolio review saved.');
        this.sample.set(null);
        this.busyReview.set(false);
      },
      error: () => this.reviewFailure(version, 'Could not save these variants. Choose an address for any ambiguous name.'),
    });
  }

  showSample(topic: string): void {
    if (!this.review()) return;
    const version = ++this.reviewVersion;
    this.busyReview.set(true);
    this.reviewMessage.set('');
    this.sample.set(null);
    this.http.get<{ subject: string; html: string }>(`${this.root}/contacts/${this.review()!.agentId}/sample`, { params: { topic } }).subscribe({
      next: result => {
        if (version !== this.reviewVersion) return;
        this.sample.set({
          subject: result.subject,
          url: this.sanitizer.bypassSecurityTrustResourceUrl('data:text/html;charset=utf-8,' + encodeURIComponent(result.html)),
        });
        this.busyReview.set(false);
      },
      error: (error: HttpErrorResponse) => this.reviewFailure(version, error.status === 404
        ? 'No current entries for this topic and contact.'
        : 'Could not render the sample email.'),
    });
  }

  private reviewFailure(version: number, message: string): void {
    if (version !== this.reviewVersion) return;
    this.reviewMessage.set(message);
    this.busyReview.set(false);
  }

  private sameVariant(first: Variant, second: Variant): boolean {
    return first.nameNormalized === second.nameNormalized && first.addressKey === second.addressKey;
  }
}
