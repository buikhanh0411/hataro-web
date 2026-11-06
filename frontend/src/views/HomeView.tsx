import React, { useState, useEffect } from 'react';
import { TabKey, ProjectItem, LogItem } from '../types';
import { ConwayBox } from '../components/hero/ConwayBox';
import { PillTabs } from '../components/navigation/PillTabs';
import { ShowcaseGrid } from '../components/showcase/ShowcaseGrid';
import { AllProjectsView } from '../components/showcase/AllProjectsView';
import { LogsList } from '../components/logs/LogsList';
import { AboutView } from '../components/about/AboutView';

export type PageView = 'home' | 'all-projects';

interface HomeViewProps {
  theme: 'dark' | 'light';
  projects: ProjectItem[];
  logs: LogItem[];
  onSelectProject: (project: ProjectItem) => void;
  redirectTarget: { name: string; url: string } | null;
  onCancelRedirect: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  theme,
  projects,
  logs,
  onSelectProject,
  redirectTarget,
  onCancelRedirect,
}) => {
  const [currentPage, setCurrentPage] = useState<PageView>('home');
  const [pageSlideDirection, setPageSlideDirection] = useState<'right' | 'left'>('right');

  const [activeTab, setActiveTab] = useState<TabKey>('showcase');
  const [tabSlideDirection, setTabSlideDirection] = useState<'right' | 'left'>('right');

  const navigateToAllProjects = () => {
    setPageSlideDirection('right');
    setCurrentPage('all-projects');
    if (typeof window !== 'undefined') {
      window.history.pushState({ page: 'all-projects' }, '', '#all-projects');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToHome = () => {
    setPageSlideDirection('left');
    setCurrentPage('home');
    if (typeof window !== 'undefined') {
      window.history.pushState({ page: 'home' }, '', window.location.pathname);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const syncHashState = () => {
      const hash = typeof window !== 'undefined' ? window.location.hash : '';
      if (hash === '#all-projects' || hash === '#projects') {
        setPageSlideDirection('right');
        setCurrentPage('all-projects');
      } else {
        setPageSlideDirection('left');
        setCurrentPage('home');
        if (hash === '#logs') {
          setActiveTab('logs');
        } else if (hash === '#about') {
          setActiveTab('about');
        } else if (hash === '#showcase' || hash === '' || hash === '#home') {
          setActiveTab('showcase');
        }
      }
    };

    syncHashState();

    window.addEventListener('hashchange', syncHashState);
    window.addEventListener('popstate', syncHashState);
    return () => {
      window.removeEventListener('hashchange', syncHashState);
      window.removeEventListener('popstate', syncHashState);
    };
  }, []);

  const handleTabChange = (newTab: TabKey) => {
    if (newTab === activeTab) return;
    const tabOrder: Record<TabKey, number> = { showcase: 0, logs: 1, about: 2 };
    if (tabOrder[newTab] > tabOrder[activeTab]) {
      setTabSlideDirection('right');
    } else {
      setTabSlideDirection('left');
    }
    setActiveTab(newTab);
  };

  return (
    <div className="w-full max-w-[760px] mx-auto">
      <div
        key={currentPage}
        className={pageSlideDirection === 'right' ? 'animate-page-slide-in-right' : 'animate-page-slide-in-left'}
      >
        {currentPage === 'home' ? (
          <div className="space-y-6">
            {/* Hộp vuông Conway's Game of Life + Tụ hạt thành QR khi click sản phẩm */}
            <ConwayBox
              theme={theme}
              redirectTarget={redirectTarget}
              onCancelRedirect={onCancelRedirect}
            />

            {/* Navigation Tabs */}
            <PillTabs activeTab={activeTab} onTabChange={handleTabChange} />

            {/* Tab Content với hiệu ứng trượt ngang không cần load trang */}
            <div
              key={activeTab}
              className={tabSlideDirection === 'right' ? 'animate-slide-from-right' : 'animate-slide-from-left'}
            >
              {activeTab === 'showcase' && (
                <ShowcaseGrid
                  projects={projects}
                  onSelectProject={onSelectProject}
                  onViewMore={navigateToAllProjects}
                />
              )}
              {activeTab === 'logs' && <LogsList logs={logs} />}
              {activeTab === 'about' && <AboutView />}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <AllProjectsView
              projects={projects}
              onBack={navigateToHome}
              onSelectProject={onSelectProject}
            />
          </div>
        )}
      </div>
    </div>
  );
};
