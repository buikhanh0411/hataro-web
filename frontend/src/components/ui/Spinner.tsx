import React from 'react';

interface SpinnerProps {
  className?: string;
}

export const Spinner: React.FC<SpinnerProps> = ({ className = 'py-24' }) => (
  <div className={`${className} flex items-center justify-center font-mono`}>
    <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent animate-spin" />
  </div>
);
