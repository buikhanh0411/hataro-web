import type { ToolCommentItem, ToolDetailItem, ToolItem } from '../../../types';
import { API_BASE_URL, deleteRequest, getJson, postJson } from '../../../shared/api/client';

export interface ToolsPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: ToolItem[];
}

export interface ToolQuery {
  page?: number;
  tag?: string;
  search?: string;
  pageSize?: number;
}

const buildQuery = ({ page = 1, tag, search, pageSize }: ToolQuery): string => {
  const params = new URLSearchParams({ page: String(page) });
  if (tag && tag !== 'ALL') params.set('tag', tag);
  if (search?.trim()) params.set('search', search.trim());
  if (pageSize) params.set('page_size', String(pageSize));
  return params.toString();
};

export const fetchTools = (query: ToolQuery = {}): Promise<ToolsPage> =>
  getJson<ToolsPage>(
    `${API_BASE_URL}/api/tools/?${buildQuery(query)}`,
    'Không tải được danh sách công cụ.',
  );

export const fetchToolTags = (): Promise<string[]> =>
  getJson<string[]>(`${API_BASE_URL}/api/tools/tags/`, 'Không tải được danh mục.');

export const fetchTool = (slug: string): Promise<ToolDetailItem> =>
  getJson<ToolDetailItem>(`${API_BASE_URL}/api/tools/${slug}/`, 'Không tải được công cụ.');

export const addToolComment = (
  slug: string,
  content: string,
  token: string,
): Promise<ToolCommentItem> =>
  postJson<ToolCommentItem>(
    `${API_BASE_URL}/api/tools/${slug}/comments/`,
    { content },
    'Không gửi được bình luận.',
    token,
  );

export const deleteToolComment = (
  slug: string,
  commentId: number,
  token: string,
): Promise<void> =>
  deleteRequest(
    `${API_BASE_URL}/api/tools/${slug}/comments/${commentId}/`,
    'Không xoá được bình luận.',
    token,
  );
