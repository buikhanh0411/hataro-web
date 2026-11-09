import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

export const LANG_KEY = 'hataro_lang';

const resources = {
  vi: {
    translation: {
      home: 'Trang chủ',
      tools: 'Công cụ',
      about: 'Về tôi',
      login: 'Đăng nhập',
      logout: 'Đăng xuất',
      profile: 'Trang cá nhân',
      settings: 'Cài đặt',
      theme: 'Giao diện',
      light: 'Sáng',
      dark: 'Tối',
      language: 'Ngôn ngữ',
    },
  },
  en: {
    translation: {
      home: 'Home',
      tools: 'Tools',
      about: 'About',
      login: 'Log in',
      logout: 'Log out',
      profile: 'Profile',
      settings: 'Settings',
      theme: 'Theme',
      light: 'Light',
      dark: 'Dark',
      language: 'Language',
    },
  },
} as const;

const stored = typeof window !== 'undefined' ? sessionStorage.getItem(LANG_KEY) : null;

i18n.use(initReactI18next).init({
  resources,
  lng: stored === 'vi' ? 'vi' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', (lng) => {
  sessionStorage.setItem(LANG_KEY, lng);
  document.documentElement.lang = lng;
});

export default i18n;
