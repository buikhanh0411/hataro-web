import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ToolItem } from '../types';
import { ConwayBox } from '../components/hero/ConwayBox';
import { ShowcaseGrid } from '../components/showcase/ShowcaseGrid';
import { PageContainer } from '../components/layout/PageContainer';
import { usePageMeta } from '../hooks/usePageMeta';
import { SITE_CONFIG } from '../config';

interface HomeViewProps {
  theme: 'dark' | 'light';
  tools: ToolItem[];
  onSelectTool: (tool: ToolItem) => void;
  redirectTarget: { name: string; url: string } | null;
  onCancelRedirect: () => void;
}

const HOME_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: SITE_CONFIG.name,
  url: SITE_CONFIG.url,
  description: SITE_CONFIG.description,
  author: { '@type': 'Person', name: SITE_CONFIG.author },
};

export const HomeView: React.FC<HomeViewProps> = ({
  theme,
  tools,
  onSelectTool,
  redirectTarget,
  onCancelRedirect,
}) => {
  const navigate = useNavigate();
  usePageMeta({ path: '/', jsonLd: HOME_JSON_LD });

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    if (hash === '#all-projects' || hash === '#projects' || hash === '#all-tools') {
      navigate('/tools', { replace: true });
    }
  }, [navigate]);

  return (
    <PageContainer>
      <div className="space-y-6">
        <ConwayBox
          theme={theme}
          redirectTarget={redirectTarget}
          onCancelRedirect={onCancelRedirect}
        />
        <ShowcaseGrid tools={tools} onSelectTool={onSelectTool} />
      </div>
    </PageContainer>
  );
};
