import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';

const STORAGE_KEY = 'trademarx-google-favorites-prompt';
const DISMISSAL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class GoogleFavoritesService {
  private memoryValue: string | null = null;

  constructor(@Inject(PLATFORM_ID) private readonly platformId: Object) {}

  shouldPrompt(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    const value = this.read();
    if (value === 'selected') return false;
    const dismissedAt = Number(value);
    return !value || !Number.isFinite(dismissedAt) || Date.now() - dismissedAt >= DISMISSAL_MS;
  }

  dismiss(): void {
    if (this.read() !== 'selected') this.write(String(Date.now()));
  }
  selected(): void { this.write('selected'); }

  private read(): string | null {
    try { return localStorage.getItem(STORAGE_KEY) ?? this.memoryValue; }
    catch { return this.memoryValue; }
  }

  private write(value: string): void {
    this.memoryValue = value;
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.setItem(STORAGE_KEY, value); } catch { /* Storage may be unavailable. */ }
  }
}
