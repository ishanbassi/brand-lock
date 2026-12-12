import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-outreach-pagination',
  standalone: true,
  template: `
    @if (total() > 0) {
      <nav class="pager" [attr.aria-label]="label()">
        <span class="range" aria-live="polite">{{ (page() - 1) * size() + 1 }}–{{ end() }} of {{ total() }}</span>
        @if (lastPage() > 1) {
          <div class="controls">
            <button type="button" class="btn-ghost" [disabled]="busy() || page() <= 1" (click)="changePage.emit(page() - 1)">Previous</button>
            <span class="range">Page {{ page() }} of {{ lastPage() }}</span>
            <button type="button" class="btn-ghost" [disabled]="busy() || page() >= lastPage()" (click)="changePage.emit(page() + 1)">Next</button>
          </div>
        }
      </nav>
    }
  `,
  styles: `
    .pager, .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .75rem; }
    .pager { justify-content: space-between; margin-top: .75rem; }
    .range { color: #475569; font-size: .8125rem; font-variant-numeric: tabular-nums; }
  `,
})
export class OutreachPaginationComponent {
  readonly label = input.required<string>();
  readonly page = input.required<number>();
  readonly size = input.required<number>();
  readonly total = input.required<number>();
  readonly busy = input(false);
  readonly changePage = output<number>();
  protected readonly lastPage = computed(() => Math.ceil(this.total() / this.size()));
  protected readonly end = computed(() => Math.min(this.page() * this.size(), this.total()));
}
