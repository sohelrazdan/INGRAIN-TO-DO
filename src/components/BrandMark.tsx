import React from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  showSubtitle?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 'md',
  showWordmark = true,
  showSubtitle = false,
}) => {
  const boxClass =
    size === 'sm' ? 'w-7 h-7 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-8 h-8 rounded-lg';
  const svgSize = size === 'sm' ? 16 : size === 'lg' ? 24 : 18;

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <div
        className={`${boxClass} bg-[#101828] dark:bg-[#1E293B] border border-slate-800/80 dark:border-slate-700 flex items-center justify-center shadow-xs shrink-0`}
        aria-hidden="true"
      >
        <svg width={svgSize} height={svgSize} viewBox="0 0 32 32" fill="none">
          <circle cx="8" cy="8.5" r="2.6" fill="#6366F1" />
          <path d="M8 14.5V24.5" stroke="#EEF2FF" strokeWidth="3.2" strokeLinecap="round" />
          <path
            d="M14 18.5L18.5 23L27.5 11"
            stroke="#6366F1"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {showWordmark && (
        <div className="min-w-0 leading-tight">
          <span
            className={`font-bold tracking-tight text-[#101828] dark:text-slate-50 whitespace-nowrap block ${
              size === 'lg' ? 'text-xl' : 'text-base'
            }`}
          >
            iTask
          </span>
          {showSubtitle && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap block">
              To-do List Software
            </span>
          )}
        </div>
      )}
    </div>
  );
};
