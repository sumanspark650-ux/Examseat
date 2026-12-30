import React from 'react';

interface PortalCard3DProps {
  accent: 'blue' | 'emerald';
  children: React.ReactNode;
}

export const PortalCard3D: React.FC<PortalCard3DProps> = ({ accent, children }) => {
  const borderClass =
    accent === 'blue'
      ? 'border-white/10 hover:border-blue-400/40'
      : 'border-white/10 hover:border-emerald-400/40';

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-slate-900/70 backdrop-blur-md shadow-2xl shadow-black/40 p-8 flex flex-col justify-between transition-colors duration-150 ${borderClass}`}
    >
      <div className="relative z-10 flex flex-col justify-between h-full">
        {children}
      </div>
    </div>
  );
};
