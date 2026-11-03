export type ProjectStatus = 'LIVE' | 'ACTIVE' | 'RELEASE' | 'BETA';

export interface ProjectItem {
  id: string;
  name: string;
  tag: string;
  status: ProjectStatus;
  statusType: 'success' | 'warning' | 'neutral';
  description: string;
  tech: string;
  linkText: string;
  url: string;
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
