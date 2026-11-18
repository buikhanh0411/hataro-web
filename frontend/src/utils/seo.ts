import { SITE_CONFIG } from '../config';

export interface SeoMeta {
  title?: string;
  description?: string;
  path?: string;
  type?: 'website' | 'article' | 'product';
  image?: string;
  keywords?: string[];
  noindex?: boolean;
  jsonLd?: object | object[];
}

const setMeta = (selector: string, attr: 'content' | 'href', value: string | null) => {
  const el = document.head.querySelector(selector);
  if (value === null) {
    el?.remove();
    return;
  }
  if (!el) {
    const node = document.createElement(selector.startsWith('link[') ? 'link' : 'meta');
    const full = selector.startsWith('meta[name=') ? 'name' : 'property';
    const key = selector.match(/(?:name|property)="([^"]+)"/)?.[1] as string;
    node.setAttribute(full === 'name' ? 'name' : 'property', key);
    node.setAttribute(attr, value);
    document.head.appendChild(node);
    return;
  }
  el.setAttribute(attr, value);
};

export const setSeo = (meta: SeoMeta): void => {
  const { name, url, logo } = SITE_CONFIG;
  const path = meta.path ?? '/';
  const canonicalUrl = `${url}${path === '/' ? '' : path}`;
  const title = meta.title ? `${meta.title} — ${name}` : name;
  const description = meta.description ?? SITE_CONFIG.description;
  const image = meta.image ?? logo;
  const type = meta.type ?? 'website';

  document.title = title;

  const set = (key: string, content: string) =>
    setMeta(`meta[name="${key}"]`, 'content', content);
  const setProp = (prop: string, content: string) =>
    setMeta(`meta[property="${prop}"]`, 'content', content);

  setMeta(`link[rel="canonical"]`, 'href', canonicalUrl);

  set('description', description);
  set('keywords', meta.keywords?.join(', ') ?? 'hataro, portfolio, tools, công cụ, dự án');

  if (meta.noindex) {
    set('robots', 'noindex, nofollow');
  } else {
    set('robots', 'index, follow');
  }

  // Open Graph
  setProp('og:site_name', name);
  setProp('og:title', title);
  setProp('og:description', description);
  setProp('og:type', type);
  setProp('og:url', canonicalUrl);
  setProp('og:image', `${url}${image}`);
  setProp('og:locale', SITE_CONFIG.lang);

  // Twitter
  set('twitter:card', 'summary_large_image');
  set('twitter:title', title);
  set('twitter:description', description);
  set('twitter:image', `${url}${image}`);

  // JSON-LD
  const cleanJsonLd = (): void => {
    document.head.querySelectorAll('script[type="application/ld+json"]').forEach((s) => s.remove());
  };
  cleanJsonLd();
  if (meta.jsonLd) {
    const scripts = Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd];
    scripts.forEach((ld) => {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.text = JSON.stringify(ld);
      document.head.appendChild(script);
    });
  }
};