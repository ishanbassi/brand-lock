export type TrademarkStatusTone = 'positive' | 'negative' | 'warning' | 'unknown';

/** Registry statuses are free text; leave unfamiliar values neutral. */
export function trademarkStatusTone(status?: string | null): TrademarkStatusTone {
  const value = (status ?? '').toUpperCase();
  if (/(ABANDON|WITHDRAW|REJECT|EXPIRED|REMOVED|REFUS|OBJECT|OPPOS)/.test(value)) return 'negative';
  if (value.includes('NOT REGISTERED')) return 'warning';
  if (/(REGISTERED|RENEWED)/.test(value)) return 'positive';
  if (/(EXAMIN|ADVERTIS|ACCEPT|FILED|FORMALIT|VIENNA|CODIFICATION|NEW APPLICATION|PENDING|HEARING|DRAFT)/.test(value)) return 'warning';
  return 'unknown';
}
