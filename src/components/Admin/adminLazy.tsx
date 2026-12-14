import React from 'react';

export function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
  chunkName = 'module'
) {
  return React.lazy(async () => {
    const retryKey = `chunk_retry_${chunkName}`;
    const pageHasBeenForceRefreshed =
      typeof window !== 'undefined'
        ? sessionStorage.getItem(retryKey) === 'true'
        : false;

    try {
      const component = await componentImport();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(retryKey);
      }
      return component;
    } catch {
      try {
        await new Promise((r) => setTimeout(r, 200));
        const component = await componentImport();
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(retryKey);
        }
        return component;
      } catch {
        try {
          await new Promise((r) => setTimeout(r, 400));
          const component = await componentImport();
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem(retryKey);
          }
          return component;
        } catch (finalError) {
          if (typeof window !== 'undefined' && !pageHasBeenForceRefreshed) {
            sessionStorage.setItem(retryKey, 'true');
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
          throw finalError;
        }
      }
    }
  });
}

export const AdminTabFallback: React.FC = () => (
  <div className="py-24 flex flex-col items-center justify-center space-y-3 text-slate-400">
    <div className="w-8 h-8 border-2 border-rose-500/20 border-t-rose-500 rounded-full animate-spin" />
    <span className="text-xs font-medium text-slate-500">Loading module...</span>
  </div>
);
