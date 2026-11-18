import React from 'react';
import { AlertCircle } from 'lucide-react';

interface FormErrorProps {
  message: string;
  className?: string;
}

export const FormError: React.FC<FormErrorProps> = ({ message, className = '' }) => (
  <p className={`text-xs text-red-400 flex items-center gap-1 ${className}`.trim()}>
    <AlertCircle className="w-3.5 h-3.5" />
    {message}
  </p>
);
