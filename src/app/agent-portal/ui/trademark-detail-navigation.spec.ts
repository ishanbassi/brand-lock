import { getTrademarkDetailNavigation } from './trademark-detail-navigation';

describe('getTrademarkDetailNavigation', () => {
  it('returns the label and route for each supported source', () => {
    expect(getTrademarkDetailNavigation('renewals')).toEqual({
      label: 'Back to Renewals', commands: ['/agent-portal/deadlines/renewals'],
    });
    expect(getTrademarkDetailNavigation('hearings')).toEqual({
      label: 'Back to Hearings', commands: ['/agent-portal/deadlines/hearings'],
    });
    expect(getTrademarkDetailNavigation('new-filings')).toEqual({
      label: 'Back to New Filings', commands: ['/agent-portal/watch/conflicts'],
    });
    expect(getTrademarkDetailNavigation('search-report')).toEqual({
      label: 'Back to Search Report', commands: ['/agent-portal/reports/search'],
    });
  });

  it('falls back to Journal Watch for an absent or unsupported source', () => {
    const expected = { label: 'Back to Journal Watch', commands: ['/agent-portal/watch/journal'] };

    expect(getTrademarkDetailNavigation(null)).toEqual(expected);
    expect(getTrademarkDetailNavigation('https://untrusted.example')).toEqual(expected);
  });
});
