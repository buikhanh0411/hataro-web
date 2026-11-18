import React from 'react';

interface PageContainerProps {
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md';
  className?: string;
}

const widths: Record<NonNullable<PageContainerProps['maxWidth']>, string> = {
  md: 'max-w-[760px]',
  sm: 'max-w-sm',
};

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  maxWidth = 'md',
  className = '',
}) => (
  <div
    className={`w-full ${widths[maxWidth]} mx-auto animate-page-slide-in-right ${className}`.trim()}
  >
    {children}
  </div>
);
