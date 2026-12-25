import React from 'react';

/** Lightweight fallback spinner used for Suspense lazy-loaded views and tabs. */
const PageLoader = ({ compact = false }) => (
  <div className={`${compact ? 'min-h-[24vh]' : 'min-h-[40vh]'} flex items-center justify-center`}>
    <div
      className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"
      aria-label="Loading"
    />
  </div>
);

export default PageLoader;
