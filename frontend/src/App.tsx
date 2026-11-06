import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ProjectItem, LogItem } from './types';
import { Header } from './components/header/Header';
import { Footer } from './components/footer/Footer';
import { HomeView } from './views/HomeView';
import { ProductDetailView } from './views/ProductDetailView';
import { PROJECTS as DEFAULT_PROJECTS } from './data/projects';
import { LOGS as DEFAULT_LOGS } from './data/logs';

export type Theme = 'dark' | 'light';

const getApiBaseUrl = () => {
  if (typeof window !== 'undefined' && window.location.hostname) {
    return `http://${window.location.hostname}:8000`;
  }
  return 'http://127.0.0.1:8000';
};

const API_BASE_URL = getApiBaseUrl();

export default function App() {
  const [projects, setProjects] = useState<ProjectItem[]>(DEFAULT_PROJECTS);
  const [logs, setLogs] = useState<LogItem[]>(DEFAULT_LOGS);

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

  useEffect(() => {
    // 1. Fetch dynamic products from Django Backend API
    fetch(`${API_BASE_URL}/api/products/`)
      .then((res) => {
        if (!res.ok) throw new Error('Network response not ok');
        return res.json();
      })
      .then((data: ProjectItem[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setProjects(data);
        }
      })
      .catch(() => {
        // Fallback silently to DEFAULT_PROJECTS if backend is offline
      });

    // 2. Fetch dynamic logs from Django Backend API
    fetch(`${API_BASE_URL}/api/logs/`)
      .then((res) => {
        if (!res.ok) throw new Error('Network response not ok');
        return res.json();
      })
      .then((data: LogItem[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setLogs(data);
        }
      })
      .catch(() => {
        // Fallback silently to DEFAULT_LOGS if backend is offline
      });
  }, []);

  const handleSelectProject = (project: ProjectItem) => {
    setRedirectTarget({
      name: project.name,
      url: project.url,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelRedirect = () => {
    setRedirectTarget(null);
  };

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-dot-grid py-6 sm:py-8 px-3 sm:px-6 flex flex-col items-center transition-colors">
        <div className="w-full max-w-[1240px] mx-auto space-y-6">
          {/* Header với thanh tìm kiếm, menu đa trang và nút Light / Dark */}
          <Header theme={theme} onToggleTheme={toggleTheme} />

          {/* Router điều hướng đa trang chuẩn Water.css */}
          <Routes>
            <Route
              path="/"
              element={
                <HomeView
                  theme={theme}
                  projects={projects}
                  logs={logs}
                  onSelectProject={handleSelectProject}
                  redirectTarget={redirectTarget}
                  onCancelRedirect={handleCancelRedirect}
                />
              }
            />
            <Route
              path="/products/:slug"
              element={<ProductDetailView apiBaseUrl={API_BASE_URL} />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          {/* Footer */}
          <Footer />
        </div>
      </div>
    </BrowserRouter>
  );
}
