import { GoogleFavoritesService } from './google-favorites.service';

describe('GoogleFavoritesService', () => {
  const key = 'trademarx-google-favorites-prompt';
  let service: GoogleFavoritesService;

  beforeEach(() => {
    localStorage.removeItem(key);
    service = new GoogleFavoritesService('browser');
  });

  afterEach(() => localStorage.removeItem(key));

  it('postpones a dismissed prompt for 30 days', () => {
    expect(service.shouldPrompt()).toBeTrue();
    service.dismiss();
    expect(new GoogleFavoritesService('browser').shouldPrompt()).toBeFalse();
    localStorage.setItem(key, String(Date.now() - 30 * 24 * 60 * 60 * 1000));
    expect(service.shouldPrompt()).toBeTrue();
  });

  it('does not prompt again after the visitor opens Google favorites', () => {
    service.selected();
    service.dismiss();
    expect(new GoogleFavoritesService('browser').shouldPrompt()).toBeFalse();
  });

  it('does not prompt during server rendering', () => {
    expect(new GoogleFavoritesService('server').shouldPrompt()).toBeFalse();
  });
});
