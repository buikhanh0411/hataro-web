export interface HataroProfile {
  username: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  avatar_url?: string;
  bio?: string;
  display_name?: string;
  date_of_birth?: string | null;
  gender?: string;
}

export type AuthProvider = 'password' | 'google' | 'github';

export const AUTH_EVENT = 'hataro-auth';

export const emitAuthChange = () => {
  window.dispatchEvent(new Event(AUTH_EVENT));
};

export const saveSession = async (
  apiBaseUrl: string,
  access: string,
  fallbackUsername = '',
  provider: AuthProvider = 'password',
): Promise<string> => {
  localStorage.setItem('hataro_token', access);
  localStorage.setItem('hataro_provider', provider);
  let username = fallbackUsername;
  try {
    const res = await fetch(`${apiBaseUrl}/api/auth/me/`, {
      headers: { Authorization: `Bearer ${access}` },
    });
    if (res.ok) {
      const me: HataroProfile = await res.json();
      username = me.username;
      localStorage.setItem('hataro_user', me.username);
      localStorage.setItem('hataro_profile', JSON.stringify(me));
      emitAuthChange();
      return username;
    }
  } catch {
    // bỏ qua, vẫn giữ token
  }
  if (fallbackUsername) localStorage.setItem('hataro_user', fallbackUsername);
  emitAuthChange();
  return username;
};

export const saveProfile = (profile: HataroProfile) => {
  localStorage.setItem('hataro_profile', JSON.stringify(profile));
  emitAuthChange();
};

export const extractAccessToken = (data: {
  access?: string;
  tokens?: { access?: string };
}): string => {
  const access = data.access ?? data.tokens?.access;
  if (!access) throw new Error('Đăng nhập thất bại.');
  return access;
};

export const loadProfile = (): HataroProfile | null => {
  const raw = localStorage.getItem('hataro_profile');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as HataroProfile;
  } catch {
    return null;
  }
};

export const loadProvider = (): AuthProvider => {
  const value = localStorage.getItem('hataro_provider');
  return value === 'google' || value === 'github' ? value : 'password';
};

export const clearSession = () => {
  localStorage.removeItem('hataro_token');
  localStorage.removeItem('hataro_user');
  localStorage.removeItem('hataro_profile');
  localStorage.removeItem('hataro_provider');
  emitAuthChange();
};
