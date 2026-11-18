import type { AuthProvider, HataroProfile } from '../utils/authStorage';
import { API_BASE_URL, getJson, patchJson, postJson } from '../../../shared/api/client';

export interface AuthTokens {
  access?: string;
  refresh?: string;
  tokens?: { access: string };
  user?: { username: string };
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  password_confirm: string;
  display_name: string;
  date_of_birth: string;
  gender: string;
}

export interface ProfileUpdatePayload {
  display_name: string;
  avatar_url: string;
  bio: string;
}

export const loginRequest = (username: string, password: string): Promise<AuthTokens> =>
  postJson<AuthTokens>(
    `${API_BASE_URL}/api/auth/token/`,
    { username, password },
    'Sai tên đăng nhập hoặc mật khẩu.',
  );

export const registerRequest = (payload: RegisterPayload): Promise<AuthTokens> =>
  postJson<AuthTokens>(
    `${API_BASE_URL}/api/auth/register/`,
    payload,
    'Đăng ký thất bại.',
  );

export const fetchMe = (token: string): Promise<HataroProfile> =>
  getJson<HataroProfile>(`${API_BASE_URL}/api/auth/me/`, 'Không tải được hồ sơ.', token);

export const updateMe = (
  token: string,
  payload: ProfileUpdatePayload,
): Promise<HataroProfile> =>
  patchJson<HataroProfile>(
    `${API_BASE_URL}/api/auth/me/`,
    payload,
    'Không lưu được hồ sơ.',
    token,
  );

export const socialLoginUrl = (provider: AuthProvider): string =>
  `${API_BASE_URL}/api/auth/social/login/${provider}/`;

export const exchangeSocialCode = (
  provider: 'google' | 'github',
  code: string,
): Promise<AuthTokens> =>
  postJson<AuthTokens>(
    `${API_BASE_URL}/api/auth/social/${provider}/`,
    { code },
    'Đăng nhập thất bại.',
  );
