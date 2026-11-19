export type ProjectStatus = 'LIVE' | 'ACTIVE' | 'RELEASE' | 'BETA';

export interface ToolItem {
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
  url?: string;
  is_paid?: boolean;
  price?: number;
  github_url?: string;
}

export interface ToolImageItem {
  id: number;
  image_url: string;
  caption: string;
  order: number;
}

export interface ToolSpecItem {
  id: number;
  spec_key: string;
  spec_value: string;
  order: number;
}

export interface ToolChangelogItem {
  id: number;
  version: string;
  notes: string;
  release_date: string;
}

export interface ToolCommentItem {
  id: number;
  author: string;
  content: string;
  created_at: string;
}

export interface ToolDetailItem extends ToolItem {
  slug: string;
  detailed_content: string;
  images: ToolImageItem[];
  specs: ToolSpecItem[];
  changelogs: ToolChangelogItem[];
  comments: ToolCommentItem[];
  created_at?: string;
  updated_at?: string;
}

export interface SocialContact {
  id: string;
  label: string;
  handle: string;
  url: string;
  iconName: 'github' | 'facebook' | 'mail';
}

