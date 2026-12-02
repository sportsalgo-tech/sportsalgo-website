import React from 'react';
import clsx from 'clsx';

interface LoadingSkeletonProps {
  className?: string;
  count?: number;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  className = 'h-6 w-full',
  count = 1,
}) => {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={clsx(
            'animate-pulse rounded-lg bg-white/5 border border-white/5',
            className
          )}
        />
      ))}
    </>
  );
};
