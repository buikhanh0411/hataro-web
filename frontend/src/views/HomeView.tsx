import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ToolItem } from '../types';
import { ConwayBox } from '../components/hero/ConwayBox';
import { ShowcaseGrid } from '../components/showcase/ShowcaseGrid';

interface HomeViewProps {
  theme: 'dark' | 'light';
  tools: ToolItem[];
  onSelectTool: (tool: ToolItem) => void;
  redirectTarget: { name: string; url: string } | null;
  onCancelRedirect: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  theme,
  tools,
  onSelectTool,
  redirectTarget,
  onCancelRedirect,
}) => {
  const navigate = useNavigate();

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    if (hash === '#all-projects' || hash === '#projects' || hash === '#all-tools') {
      navigate('/tools', { replace: true });
    }
  }, [navigate]);

  return (
    <div className="w-full max-w-[760px] mx-auto animate-page-slide-in-right">
      <div className="space-y-6">
        <ConwayBox
          theme={theme}
          redirectTarget={redirectTarget}
          onCancelRedirect={onCancelRedirect}
        />

        <ShowcaseGrid tools={tools} onSelectTool={onSelectTool} />
      </div>
    </div>
  );
};
