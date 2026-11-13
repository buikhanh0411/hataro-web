import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  AUTH_EVENT,
  clearSession,
  emitAuthChange,
  loadProfile,
  loadProvider,
  saveSession as persistSession,
  type AuthProvider as ProviderId,
  type HataroProfile,
} from '../utils/authStorage';
import { API_BASE_URL } from '../../../shared/api/client';

interface AuthContextValue {
  token: string | null;
  username: string | null;
  provider: ProviderId;
  profile: HataroProfile | null;
  login: (
    access: string,
    fallbackUsername?: string,
    provider?: ProviderId,
  ) => Promise<string>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const readToken = () =>
  typeof window !== 'undefined' ? localStorage.getItem('hataro_token') : null;
const readUsername = () =>
  typeof window !== 'undefined' ? localStorage.getItem('hataro_user') : null;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(() => readToken());
  const [username, setUsername] = useState<string | null>(() => readUsername());
  const [provider, setProvider] = useState<ProviderId>(() => loadProvider());
  const [profile, setProfile] = useState<HataroProfile | null>(() => loadProfile());

  useEffect(() => {
    const sync = () => {
      setToken(readToken());
      setUsername(readUsername());
      setProvider(loadProvider());
      setProfile(loadProfile());
    };
    window.addEventListener(AUTH_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(AUTH_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const login = useCallback(
    async (access: string, fallbackUsername = '', nextProvider: ProviderId = 'password') => {
      const resolved = await persistSession(API_BASE_URL, access, fallbackUsername, nextProvider);
      setToken(access);
      return resolved;
    },
    [],
  );

  const logout = useCallback(() => {
    clearSession();
    setToken(null);
  }, []);

  return (
    <AuthContext.Provider value={{ token, username, provider, profile, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export { emitAuthChange };
