import { useState } from 'react';
import { TabKey } from './types';
import { Header } from './components/header/Header';
import { HeroToy } from './components/hero/HeroToy';
import { SpecBar } from './components/hero/SpecBar';
import { PillTabs } from './components/navigation/PillTabs';
import { ShowcaseGrid } from './components/showcase/ShowcaseGrid';
import { LogsList } from './components/logs/LogsList';
import { AboutView } from './components/about/AboutView';
import { Footer } from './components/footer/Footer';
import { PROJECTS } from './data/projects';
import { LOGS } from './data/logs';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('showcase');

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
        {activeTab === 'showcase' && <ShowcaseGrid projects={PROJECTS} />}
        {activeTab === 'logs' && <LogsList logs={LOGS} />}
        {activeTab === 'about' && <AboutView />}

        {/* Footer */}
        <Footer />
      </div>
    </div>
  );
}
