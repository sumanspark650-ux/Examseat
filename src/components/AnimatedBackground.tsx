import React from 'react';

interface AnimatedBackgroundProps {
  variant?: 'portal' | 'workspace';
}

export const AnimatedBackground: React.FC<AnimatedBackgroundProps> = ({
  variant = 'portal',
}) => {
  const isWorkspace = variant === 'workspace';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none bg-[#030712] print:hidden"
    >
      {/* Top-left deep royal-blue ambient corner glow */}
      <div
        className={`absolute inset-0 ${
          isWorkspace
            ? 'bg-[radial-gradient(ellipse_62%_56%_at_6%_4%,rgba(30,64,175,0.22),transparent_68%)]'
            : 'bg-[radial-gradient(ellipse_58%_54%_at_8%_6%,rgba(29,78,216,0.34),transparent_66%)]'
        }`}
      />

      {/* Bottom-right royal-blue ambient corner glow */}
      <div
        className={`absolute inset-0 ${
          isWorkspace
            ? 'bg-[radial-gradient(ellipse_60%_56%_at_94%_96%,rgba(29,78,216,0.20),transparent_68%)]'
            : 'bg-[radial-gradient(ellipse_56%_52%_at_92%_94%,rgba(37,99,235,0.30),transparent_66%)]'
        }`}
      />

      {/* Subtle center glow behind portal hero */}
      {!isWorkspace && (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_40%_34%_at_50%_30%,rgba(37,99,235,0.14),transparent_70%)]" />
      )}

      {/* Soft dark vignette for crisp edge depth */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_95%_95%_at_50%_50%,transparent_48%,rgba(1,4,12,0.58)_100%)]" />
    </div>
  );
};
