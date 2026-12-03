export interface PrintableTrademark {
  name?: string | null;
  applicationNo?: number | null;
  trademarkStatus?: string | null;
  artworkUrl?: string | null;
  fields: PrintField[];
  details?: string | null;
  sections: PrintSection[];
}

export interface PrintField { label: string; value: unknown; }
export interface PrintSection { title: string; fields: PrintField[]; }

/** Opens the same browser print view for journal and portfolio records. */
export function printTrademark(frame: HTMLIFrameElement, mark: PrintableTrademark): Promise<void> {
  const doc = frame.contentDocument;
  if (!doc || !frame.contentWindow) return Promise.reject(new Error('Print view unavailable'));
  const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
  const fields = (items: PrintField[]): string => items.map(item =>
    `<div class="field"><span class="label">${escape(item.label)}</span><span>${escape(item.value == null || item.value === '' ? '—' : item.value)}</span></div>`,
  ).join('');
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Trademark record — ${escape(mark.applicationNo || mark.name || 'mark')}</title>
    <style>
      @page { size: A4; margin: 15mm; }
      * { box-sizing: border-box; } body { color: #202a36; font: 10pt Arial, sans-serif; }
      header { border-bottom: 3px solid #1f4e79; padding-bottom: 12px; margin-bottom: 18px; }
      h1 { margin: 0 0 4px; font-size: 20pt; } h2 { color: #1f4e79; font-size: 12pt; margin: 22px 0 10px; }
      .meta, .label { color: #596575; } .summary { display: flex; gap: 20px; align-items: flex-start; }
      .status-positive { color:#11603b; } .status-negative { color:#a12b2b; } .status-warning { color:#795000; } .status-unknown { color:#596575; }
      .artwork { width: 120px; height: 120px; object-fit: contain; border: 1px solid #d8dde4; flex-shrink: 0; }
      .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; flex: 1; }
      .field { overflow-wrap: anywhere; white-space: pre-wrap; } .label { display: block; font-size: 8pt; font-weight: bold; text-transform: uppercase; margin-bottom: 3px; }
      .description { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; }
      footer { margin-top: 22px; border-top: 1px solid #d8dde4; padding-top: 8px; color: #596575; font-size: 8pt; }
    </style></head><body>
    <header><h1>${escape(mark.name || 'Untitled mark')}</h1><div class="meta">Trademark record · Application ${escape(mark.applicationNo || '—')} · <span class="status-${trademarkStatusTone(mark.trademarkStatus)}">${escape(mark.trademarkStatus || 'Status pending')}</span></div></header>
    <h2>Trademark application details</h2><div class="summary">
    ${mark.artworkUrl ? `<img class="artwork" src="${escape(mark.artworkUrl)}" alt="Trademark artwork">` : ''}
    <div class="fields">${fields(mark.fields)}</div></div>
    <h2>Goods &amp; services</h2><div class="description">${escape(mark.details || 'No description on record.')}</div>
    ${mark.sections.filter(section => section.fields.length).map(section => `<h2>${escape(section.title)}</h2><div class="fields">${fields(section.fields)}</div>`).join('')}
    <footer>Generated ${escape(new Date().toLocaleDateString('en-IN'))}</footer></body></html>`);
  doc.close();
  const artwork = doc.images[0];
  const ready = !artwork || artwork.complete ? Promise.resolve() : new Promise<void>(resolve => {
    const timer = window.setTimeout(resolve, 5000);
    const finish = (): void => { window.clearTimeout(timer); resolve(); };
    artwork.addEventListener('load', finish, { once: true });
    artwork.addEventListener('error', finish, { once: true });
  });
  return ready.then(() => { frame.contentWindow?.focus(); frame.contentWindow?.print(); });
}

export function createTrademarkPrintFrame(): HTMLIFrameElement {
  const frame = document.createElement('iframe');
  frame.title = 'Printable trademark record';
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(frame);
  return frame;
}
import { trademarkStatusTone } from './trademark-status';

