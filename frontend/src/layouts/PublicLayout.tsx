import React from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { getPublicOverview, publicOverviewQueryKey } from '../services/publicContent';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { data } = useQuery({
    queryKey: publicOverviewQueryKey,
    queryFn: getPublicOverview,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });

  return (
    <div className="hb-public-shell relative min-h-screen flex flex-col overflow-x-clip text-[var(--color-text)]">
      <a className="hb-skip-link" href="#main-content">Skip to main content</a>
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1">
        <PageTransition key={location.pathname}>{children}</PageTransition>
      </main>
      <PublicFooter siteContent={data?.data?.siteContent} />
    </div>
  );
}
