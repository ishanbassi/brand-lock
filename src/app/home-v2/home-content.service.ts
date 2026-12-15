import { HttpBackend, HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { IFirmFiling } from '../../models/firm-filing.model';
import { HOME_ARTICLES_PATH, HOME_FILINGS_PATH, type HomeArticle } from './home-content';

@Injectable({ providedIn: 'root' })
export class HomeContentService {
  // These same-origin endpoints serve public data without the API auth interceptor.
  private readonly http = new HttpClient(inject(HttpBackend));

  articles() {
    return this.http.get<HomeArticle[]>(HOME_ARTICLES_PATH);
  }

  filings() {
    return this.http.get<IFirmFiling[]>(HOME_FILINGS_PATH);
  }
}
