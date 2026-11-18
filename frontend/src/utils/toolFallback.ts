import type { ToolDetailItem, ToolItem } from '../types';

export const toolItemToDetail = (tool: ToolItem): ToolDetailItem => ({
  id: tool.id,
  name: tool.name,
  title: tool.name,
  slug: tool.slug || String(tool.id),
  tag: tool.tag,
  status: tool.status,
  statusType: tool.statusType,
  status_type: tool.statusType,
  is_paid: tool.is_paid || false,
  price: tool.price || 0,
  short_description: tool.description || tool.short_description || '',
  detailed_content: `### Chi tiết dự án ${tool.name}\n\n${tool.description || ''}\n\n- **Công nghệ nền tảng**: ${tool.tech || 'Modern Stack'}\n- **Phân loại**: ${tool.tag}\n- **Trạng thái**: ${tool.status}`,
  github_url:
    tool.url && tool.url.includes('github')
      ? tool.url
      : tool.github_url || 'https://github.com/buikhanh0411',
  linkText: tool.linkText,
  url: tool.url,
  images: [],
  specs: [
    {
      id: 1,
      spec_key: 'Ngôn ngữ & Công nghệ',
      spec_value: tool.tech || 'Modern Stack',
      order: 1,
    },
    { id: 2, spec_key: 'Phân loại kỹ thuật', spec_value: tool.tag, order: 2 },
    {
      id: 3,
      spec_key: 'Trạng thái phát hành',
      spec_value: String(tool.status),
      order: 3,
    },
  ],
  changelogs: [
    {
      id: 1,
      version: 'v1.0.0',
      release_date: '2026',
      notes: `Khởi tạo kiến trúc và phát hành phiên bản đầu tiên của ${tool.name}.`,
    },
  ],
  comments: [],
});
