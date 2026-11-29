/** A safe, finite set of screens a trademark detail page can return to. */
export type TrademarkDetailOrigin =
  | 'portfolio' | 'renewals' | 'upcoming-renewals' | 'overdue-renewals'
  | 'hearings' | 'new-filings' | 'search-report' | 'journal-watch';

export interface TrademarkDetailNavigation { label: string; commands: string[]; }

const navigationByOrigin: Record<TrademarkDetailOrigin, TrademarkDetailNavigation> = {
  portfolio: { label: 'Back to Portfolio', commands: ['/agent-portal/portfolio'] },
  renewals: { label: 'Back to Renewals', commands: ['/agent-portal/deadlines/renewals'] },
  'upcoming-renewals': { label: 'Back to Upcoming Renewals', commands: ['/agent-portal/deadlines/renewals/upcoming'] },
  'overdue-renewals': { label: 'Back to Overdue Renewals', commands: ['/agent-portal/deadlines/renewals/overdue'] },
  hearings: { label: 'Back to Hearings', commands: ['/agent-portal/deadlines/hearings'] },
  'new-filings': { label: 'Back to New Filings', commands: ['/agent-portal/watch/conflicts'] },
  'search-report': { label: 'Back to Search Report', commands: ['/agent-portal/reports/search'] },
  'journal-watch': { label: 'Back to Journal Watch', commands: ['/agent-portal/watch/journal'] },
};

export function getTrademarkDetailNavigation(origin: string | null | undefined): TrademarkDetailNavigation {
  return navigationByOrigin[origin as TrademarkDetailOrigin] ?? navigationByOrigin['journal-watch'];
}
