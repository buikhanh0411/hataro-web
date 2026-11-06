export type ProjectStatus = 'LIVE' | 'ACTIVE' | 'RELEASE' | 'BETA';

export interface ProjectItem {
  id: string | number;
  name: string;
  title?: string;
  slug?: string;
  tag: string;
  status: ProjectStatus | string;
  statusType: 'success' | 'warning' | 'neutral';
  status_type?: 'success' | 'warning' | 'neutral' | string;
  description?: string;
  short_description?: string;
  tech?: string;
  linkText: string;
  url: string;
  is_paid?: boolean;
  price?: number;
  demo_url?: string;
  github_url?: string;
}

export interface ProductImageItem {
  id: number;
  image_url: string;
  caption: string;
  order: number;
}

export interface ProductSpecItem {
  id: number;
  spec_key: string;
  spec_value: string;
  order: number;
}

export interface ProductChangelogItem {
  id: number;
  version: string;
  notes: string;
  release_date: string;
}

export interface ProductCommentItem {
  id: number;
  author: string;
  content: string;
  created_at: string;
}

export interface ProductDetailItem extends ProjectItem {
  slug: string;
  detailed_content: string;
  images: ProductImageItem[];
  specs: ProductSpecItem[];
  changelogs: ProductChangelogItem[];
  comments: ProductCommentItem[];
  created_at?: string;
  updated_at?: string;
}

export interface LogItem {
  id: string;
  tag: string;
  title: string;
  date: string;
}

export interface SocialContact {
  id: string;
  label: string;
  handle: string;
  url: string;
  iconName: 'github' | 'facebook' | 'mail';
}

export type TabKey = 'showcase' | 'logs' | 'about';

