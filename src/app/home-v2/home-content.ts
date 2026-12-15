export const HOME_ARTICLES_PATH = '/_content/home/articles';
export const HOME_FILINGS_PATH = '/_content/home/filings';

export interface HomeArticle {
  title: string;
  slug: string;
  excerpt: string;
  imagePath?: string;
}

export interface HomeRenderContext {
  homeArticles?: HomeArticle[];
}
