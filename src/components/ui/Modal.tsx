import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className={`relative w-full ${sizeClasses[size]} animate-scale-in`}>
        <div className="card max-h-[90vh] overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-800 px-6 py-4">
            <h3 className="text-lg font-semibold text-white">{title}</h3>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-navy-400 transition-colors hover:bg-navy-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="max-h-[calc(90vh-64px)] overflow-y-auto p-6">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
