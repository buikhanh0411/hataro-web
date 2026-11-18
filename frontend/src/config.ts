export const SITE_CONFIG = {
  name: 'Hataro',
  title: 'Hataro — Portable & Minimal Portfolio',
  description:
    'Trang portfolio cá nhân của Hataro: bộ sưu tập công cụ, dự án và sản phẩm tối giản mang phong cách Nothing OS.',
  url: (import.meta.env.VITE_SITE_URL as string) || 'https://kaizan.io.vn',
  logo: '/logo.jpg',
  lang: 'vi',
  author: 'Hataro',
  social: {
    github: 'https://github.com/buikhanh0411',
    facebook: 'https://web.facebook.com/buikhanh0411?locale=vi_VN',
  },
} as const;