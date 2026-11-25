import React, { useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const Avatar: React.FC<AvatarProps> = ({ name, src, size = 'sm' }) => {
  const [failed, setFailed] = useState(false);

  const initials = (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[10px]'
      : size === 'sm'
      ? 'w-7 h-7 text-xs'
      : size === 'lg'
      ? 'w-12 h-12 text-base'
      : 'w-9 h-9 text-xs';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`${sizeClass} rounded-full shrink-0 inline-flex items-center justify-center font-semibold bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC] border border-[#6366F1]/15`}
    >
      {initials || 'U'}
    </span>
  );
};
