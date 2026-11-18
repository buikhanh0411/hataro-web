import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import type { ToolItem } from './types';
import { Header, Footer } from './features/layout';
import { AuthProvider } from './features/auth';
import { TOOLS as DEFAULT_TOOLS } from './data/tools';

const HomeView = lazy(() =>
  import('./features/tools/views/HomeView').then((m) => ({ default: m.HomeView })),
);
const ToolDetailView = lazy(() =>
  import('./features/tools/views/ToolDetailView').then((m) => ({ default: m.ToolDetailView })),
);
const AllToolsView = lazy(() =>
  import('./features/tools/views/AllToolsView').then((m) => ({ default: m.AllToolsView })),
);
const AboutView = lazy(() =>
  import('./features/about/views/AboutView').then((m) => ({ default: m.AboutView })),
);
const AuthView = lazy(() =>
  import('./features/auth/views/AuthView').then((m) => ({ default: m.AuthView })),
);
const UserProfileView = lazy(() =>
  import('./features/profile/views/UserProfileView').then((m) => ({ default: m.UserProfileView })),
);
const SocialCallbackView = lazy(() =>
  import('./features/auth/views/SocialCallbackView').then((m) => ({ default: m.SocialCallbackView })),
);

export type Theme = 'dark' | 'light';

const PageFallback = () => (
  <div className="py-24 flex items-center justify-center font-mono">
    <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent animate-spin" />
  </div>
);

export default function App() {
  // Trang chủ dùng dữ liệu showcase tĩnh, chỉ /tools mới fetch từ API.
  const tools = DEFAULT_TOOLS;

  // Quản lý Theme Sáng / Tối (lưu vào localStorage)
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('hataro_theme') as Theme;
      if (saved === 'light' || saved === 'dark') return saved;
      if (window.matchMedia('(prefers-color-scheme: light)').matches) {
        return 'light';
      }
    }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('hataro_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // State chuyển hướng khi user click xem QR demo
  const [redirectTarget, setRedirectTarget] = useState<{ name: string; url: string } | null>(null);

  const handleSelectTool = (tool: ToolItem) => {
    setRedirectTarget({
      name: tool.name,
      url: tool.url ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelRedirect = () => {
    setRedirectTarget(null);
  };

  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-dot-grid py-6 sm:py-8 px-3 sm:px-6 flex flex-col items-center transition-colors">
          <div className="w-full max-w-[1240px] mx-auto space-y-6">
            {/* Header với thanh tìm kiếm, menu đa trang và nút Light / Dark */}
            <Header theme={theme} onToggleTheme={toggleTheme} />

            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <HomeView
                      theme={theme}
                      tools={tools}
                      onSelectTool={handleSelectTool}
                      redirectTarget={redirectTarget}
                      onCancelRedirect={handleCancelRedirect}
                    />
                  }
                />
                <Route
                  path="/about"
                  element={
                    <div className="w-full max-w-[760px] mx-auto animate-page-slide-in-right">
                      <AboutView />
                    </div>
                  }
                />
                <Route
                  path="/tools"
                  element={
                    <div className="w-full max-w-[760px] mx-auto animate-page-slide-in-right">
                      <AllToolsView onSelectTool={handleSelectTool} />
                    </div>
                  }
                />
                <Route path="/projects" element={<Navigate to="/tools" replace />} />
                <Route path="/login" element={<AuthView />} />
                <Route path="/login/callback" element={<SocialCallbackView />} />
                <Route path="/user-profile" element={<UserProfileView />} />
                <Route path="/tools/:slug" element={<ToolDetailView />} />
                <Route path="/products/:slug" element={<Navigate to="/tools" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>

            {/* Footer */}
            <Footer />
          </div>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
