import type { ToolDetailItem } from '../../../types';
import { TOOLS as DEFAULT_TOOLS } from '../../../data/tools';

export const buildStaticToolFallback = (slug: string): ToolDetailItem | null => {
  const staticMatch = DEFAULT_TOOLS.find(
    (p) => String(p.id) === slug || p.slug === slug,
  );

  if (!staticMatch) return null;

  return {
    id: staticMatch.id,
    name: staticMatch.name,
    title: staticMatch.name,
    slug: staticMatch.slug || String(staticMatch.id),
    tag: staticMatch.tag,
    status: staticMatch.status,
    statusType: staticMatch.statusType,
    status_type: staticMatch.statusType,
    is_paid: staticMatch.is_paid || false,
    price: staticMatch.price || 0,
    short_description: staticMatch.description || staticMatch.short_description || '',
    detailed_content: `### Chi tiết dự án ${staticMatch.name}\n\n${staticMatch.description || ''}\n\n- **Công nghệ nền tảng**: ${staticMatch.tech}\n- **Phân loại**: ${staticMatch.tag}\n- **Trạng thái**: ${staticMatch.status}`,
    github_url:
      staticMatch.url && staticMatch.url.includes('github')
        ? staticMatch.url
        : 'https://github.com/buikhanh0411',
    linkText: staticMatch.linkText,
    url: staticMatch.url,
    images: [],
    specs: [
      {
        id: 1,
        spec_key: 'Ngôn ngữ & Công nghệ',
        spec_value: staticMatch.tech || 'Modern Stack',
        order: 1,
      },
      {
        id: 2,
        spec_key: 'Phân loại kỹ thuật',
        spec_value: staticMatch.tag,
        order: 2,
      },
      {
        id: 3,
        spec_key: 'Trạng thái phát hành',
        spec_value: String(staticMatch.status),
        order: 3,
      },
    ],
    changelogs: [
      {
        id: 1,
        version: 'v1.0.0',
        release_date: '2026',
        notes: `Khởi tạo kiến trúc và phát hành phiên bản đầu tiên của ${staticMatch.name}.`,
      },
    ],
    comments: [],
  };
};
