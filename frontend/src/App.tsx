import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import type { ToolItem } from './types';
import { Header } from './components/header/Header';
import { Footer } from './components/footer/Footer';
import { PageContainer } from './components/layout/PageContainer';
import { Spinner } from './components/ui/Spinner';
import { AuthProvider } from './context/AuthContext';
import { TOOLS as DEFAULT_TOOLS } from './data/tools';

const HomeView = lazy(() => import('./views/HomeView').then((m) => ({ default: m.HomeView })));
const ToolDetailView = lazy(() =>
  import('./views/ToolDetailView').then((m) => ({ default: m.ToolDetailView })),
);
const AllToolsView = lazy(() =>
  import('./views/AllToolsView').then((m) => ({ default: m.AllToolsView })),
);
const AboutView = lazy(() => import('./views/AboutView').then((m) => ({ default: m.AboutView })));
const AuthView = lazy(() => import('./views/AuthView').then((m) => ({ default: m.AuthView })));
const UserProfileView = lazy(() =>
  import('./views/UserProfileView').then((m) => ({ default: m.UserProfileView })),
);
const SocialCallbackView = lazy(() =>
  import('./views/SocialCallbackView').then((m) => ({ default: m.SocialCallbackView })),
);

export type Theme = 'dark' | 'light';

export default function App() {
  const tools = DEFAULT_TOOLS;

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

  const [redirectTarget, setRedirectTarget] = useState<{ name: string; url: string } | null>(null);

  const handleSelectTool = (tool: ToolItem) => {
    setRedirectTarget({ name: tool.name, url: tool.url ?? '' });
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
            <Header theme={theme} onToggleTheme={toggleTheme} />

            <Suspense fallback={<Spinner />}>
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
                    <PageContainer>
                      <AboutView />
                    </PageContainer>
                  }
                />
                <Route
                  path="/tools"
                  element={
                    <PageContainer>
                      <AllToolsView onSelectTool={handleSelectTool} />
                    </PageContainer>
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

            <Footer />
          </div>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
