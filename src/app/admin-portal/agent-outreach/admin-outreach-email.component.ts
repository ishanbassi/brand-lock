import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ApplicationConfigService } from '../../core/config/application-config.service';

@Component({
  standalone: true,
  imports: [RouterLink],
  styleUrl: './_outreach.scss',
  template: `
    <div class="admin-page outreach-page">
      <a class="back-link" routerLink="/admin-portal/agent-outreach">Agent outreach</a>
      <header class="page-header">
        <div>
          <h1 class="page-title">Campaign email</h1>
          <p class="page-sub">Preview of the original launch email introducing the trademark portfolio software.</p>
        </div>
        <a class="btn-ghost" routerLink="/admin-portal/agent-outreach/launch-campaign">Original launch campaign</a>
      </header>
      @if (preview(); as email) {
        <iframe class="email-preview" title="Original launch email preview" sandbox [src]="email"></iframe>
      } @else if (failed()) {
        <p class="alert-error" role="alert">Could not load the email preview.</p>
        <button type="button" class="btn-ghost" (click)="loadPreview()">Try again</button>
      } @else {
        <p role="status">Loading campaign email…</p>
      }
    </div>
  `,
})
export class AdminOutreachEmailComponent {
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly endpoint = inject(ApplicationConfigService).getEndpointFor('api/admin/agent-outreach/preview');
  private readonly untilDestroyed = takeUntilDestroyed<string>();
  protected readonly preview = signal<SafeResourceUrl | null>(null);
  protected readonly failed = signal(false);

  constructor() { this.loadPreview(); }

  protected loadPreview(): void {
    this.failed.set(false);
    this.http.get(this.endpoint, { responseType: 'text' }).pipe(this.untilDestroyed).subscribe({
      next: html => this.preview.set(this.sanitizer.bypassSecurityTrustResourceUrl('data:text/html;charset=utf-8,' + encodeURIComponent(html))),
      error: () => this.failed.set(true),
    });
  }
}
