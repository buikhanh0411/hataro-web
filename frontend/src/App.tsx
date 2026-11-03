import { useState, useEffect } from 'react';
import { TabKey, ProjectItem, LogItem } from './types';
import { Header } from './components/header/Header';
import { ConwayBox } from './components/hero/ConwayBox';
import { PillTabs } from './components/navigation/PillTabs';
import { ShowcaseGrid } from './components/showcase/ShowcaseGrid';
import { LogsList } from './components/logs/LogsList';
import { AboutView } from './components/about/AboutView';
import { Footer } from './components/footer/Footer';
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
  const [activeTab, setActiveTab] = useState<TabKey>('showcase');
  const [slideDirection, setSlideDirection] = useState<'right' | 'left'>('right');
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

  // Chuyển tab mượt mà kèm hiệu ứng trượt ngang
  const handleTabChange = (newTab: TabKey) => {
    if (newTab === activeTab) return;
    const tabOrder: Record<TabKey, number> = { showcase: 0, logs: 1, about: 2 };
    if (tabOrder[newTab] > tabOrder[activeTab]) {
      setSlideDirection('right'); // Trượt từ phải sang
    } else {
      setSlideDirection('left'); // Trượt từ trái sang
    }
    setActiveTab(newTab);
  };

  // State chuyển hướng khi user click vào sản phẩm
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
    // Cuộn nhẹ lên đầu trang để người dùng chiêm ngưỡng các hạt tụ thành QR
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelRedirect = () => {
    setRedirectTarget(null);
  };

  return (
    <div className="min-h-screen bg-dot-grid py-10 px-4 flex flex-col items-center transition-colors">
      <div className="w-full max-w-[720px] mx-auto space-y-6">
        {/* Header với nút bật tắt Light / Dark */}
        <Header theme={theme} onToggleTheme={toggleTheme} />

        {/* Hộp vuông Conway's Game of Life + Tụ hạt thành QR khi click sản phẩm */}
        <ConwayBox
          theme={theme}
          redirectTarget={redirectTarget}
          onCancelRedirect={handleCancelRedirect}
        />

        {/* Navigation Tabs */}
        <PillTabs activeTab={activeTab} onTabChange={handleTabChange} />

        {/* Tab Content với hiệu ứng trượt ngang không cần load trang */}
        <div
          key={activeTab}
          className={slideDirection === 'right' ? 'animate-slide-from-right' : 'animate-slide-from-left'}
        >
          {activeTab === 'showcase' && (
            <ShowcaseGrid
              projects={projects}
              onSelectProject={handleSelectProject}
            />
          )}
          {activeTab === 'logs' && <LogsList logs={logs} />}
          {activeTab === 'about' && <AboutView />}
        </div>

        {/* Footer */}
        <Footer />
      </div>
    </div>
  );
}
