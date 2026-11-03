import { useState, useEffect } from 'react';
import { TabKey, ProjectItem, LogItem } from './types';
import { Header } from './components/header/Header';
import { HeroToy } from './components/hero/HeroToy';
import { SpecBar } from './components/hero/SpecBar';
import { PillTabs } from './components/navigation/PillTabs';
import { ShowcaseGrid } from './components/showcase/ShowcaseGrid';
import { LogsList } from './components/logs/LogsList';
import { AboutView } from './components/about/AboutView';
import { Footer } from './components/footer/Footer';
import { PROJECTS as DEFAULT_PROJECTS } from './data/projects';
import { LOGS as DEFAULT_LOGS } from './data/logs';

const API_BASE_URL = 'http://127.0.0.1:8000';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('showcase');
  const [projects, setProjects] = useState<ProjectItem[]>(DEFAULT_PROJECTS);
  const [logs, setLogs] = useState<LogItem[]>(DEFAULT_LOGS);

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

  return (
    <div className="min-h-screen bg-dot-grid py-10 px-4 flex flex-col items-center">
      <div className="w-full max-w-[720px] mx-auto space-y-6">
        {/* Header */}
        <Header />

        {/* Hero Toy (Interactive LED Matrix + Live Clock) */}
        <HeroToy />

        {/* Mini Spec Bar */}
        <SpecBar />

        {/* Navigation Tabs */}
        <PillTabs activeTab={activeTab} onTabChange={setActiveTab} />

        {/* Tab Content */}
        {activeTab === 'showcase' && <ShowcaseGrid projects={projects} />}
        {activeTab === 'logs' && <LogsList logs={logs} />}
        {activeTab === 'about' && <AboutView />}

        {/* Footer */}
        <Footer />
      </div>
    </div>
  );
}
