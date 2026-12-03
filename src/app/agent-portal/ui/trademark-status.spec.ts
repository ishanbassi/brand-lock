import { trademarkStatusTone } from './trademark-status';

describe('trademarkStatusTone', () => {
  it('assigns meaningful colors to registry statuses', () => {
    expect(trademarkStatusTone('Registered')).toBe('positive');
    expect(trademarkStatusTone('Renewed')).toBe('positive');
    expect(trademarkStatusTone('Refused')).toBe('negative');
    expect(trademarkStatusTone('Objected')).toBe('negative');
    expect(trademarkStatusTone('Under Examination')).toBe('warning');
    expect(trademarkStatusTone('Not registered')).toBe('warning');
    expect(trademarkStatusTone('unknown')).toBe('unknown');
  });
});
