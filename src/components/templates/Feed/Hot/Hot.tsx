'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutDashboard, Orbit, Trophy, Waypoints } from 'lucide-react';
import { Badge } from '@/atoms/Badge/Badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/atoms/Tabs/Tabs';
import { useAwardNotificationCount } from '@/hooks/useAwards/useAwards';
import { useIsMobile } from '@/hooks/useIsMobile/useIsMobile';
import { useRequireAuth } from '@/hooks/useRequireAuth/useRequireAuth';
import { getArenaSnapshotTimeframes } from '@/libs/arena/dashboard';
import { ARENA_REACH_OPTIONS } from '@/libs/arena/reach';
import { type ArenaTab, getArenaTab, getArenaTabUrl } from '@/libs/arena/url';
import { canonicalizeTagLabel, isValidTagLabel } from '@/libs/utils/utils';
import { MobileHeader } from '@/molecules/MobileHeader/MobileHeader';
import { Arena } from '@/organisms/Arena/Arena';
import styles from '@/organisms/Arena/Arena.module.css';
import { ArenaDashboard } from '@/organisms/Arena/ArenaDashboard';
import { ArenaDashboardTagPicker } from '@/organisms/Arena/ArenaDashboardTagPicker';
import { ArenaMobileFilters } from '@/organisms/Arena/ArenaMobileFilters';
import { ARENA_REACH_MENU_OPTIONS, ArenaReachPicker } from '@/organisms/Arena/ArenaReachPicker';
import { ArenaResetButton } from '@/organisms/Arena/ArenaResetButton';
import type { ArenaPostCoverage } from '@/organisms/Arena/ArenaSummaryCards';
import { ArenaTimeframePicker } from '@/organisms/Arena/ArenaTimeframePicker';
import { AwardsPage } from '@/organisms/Awards/AwardsPage';
import { ContentLayout } from '@/organisms/ContentLayout/ContentLayout';
import { useAuthStore } from '@/stores/auth/auth.store';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export function Hot() {
  return (
    <Suspense>
      <HotContent />
    </Suspense>
  );
}

function HotContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tab = getArenaTab(searchParams);
  const showControls = tab === 'arena' || tab === 'graph';
  const hasMobileFilters = tab === 'dashboard' || showControls;
  const requestedTopic = canonicalizeTagLabel(searchParams.get('tag') ?? '');
  const leaderboardTopic = isValidTagLabel(requestedTopic) ? requestedTopic : null;
  const leaderboardTimeframes = getArenaSnapshotTimeframes(leaderboardTopic);
  const leaderboardTimeframe =
    leaderboardTimeframes.find((value) => value === searchParams.get('timeframe')) ?? TIMEFRAME.THIS_MONTH;
  const currentUserPubky = useAuthStore((state) => state.currentUserPubky);
  const { requireAuth } = useRequireAuth();
  const leaderboardReach = currentUserPubky
    ? (ARENA_REACH_OPTIONS.find(({ value }) => value === searchParams.get('reach'))?.value ?? REACH.FRIENDS)
    : REACH.ALL;
  const newAwards = useAwardNotificationCount();
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tabs = tabsRef.current;
    if (!tabs) return;

    const alignTabs = () => {
      const activeTab = tabs.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!activeTab) return;

      // Reveal the later tabs without scrolling the selected tab out of view or moving the page.
      const activeLeft = tabs.scrollLeft + activeTab.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
      const left = tab === 'dashboard' ? 0 : Math.max(0, Math.min(activeLeft, tabs.scrollWidth - tabs.clientWidth));
      if (Math.abs(tabs.scrollLeft - left) > 1) tabs.scrollTo({ left });
    };

    alignTabs();
    const observer = new ResizeObserver(alignTabs);
    observer.observe(tabs);
    return () => observer.disconnect();
  }, [tab, newAwards]);
  const [controlsTarget, setControlsTarget] = useState<HTMLDivElement | null>(null);
  const isMobile = useIsMobile();
  const isPhone = useIsMobile({ breakpoint: 'sm' });
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  // Keep the metric above the dashboard's filter-keyed remounts.
  const [postCoverage, setPostCoverage] = useState<ArenaPostCoverage>('replies');
  useEffect(() => {
    if (!isPhone || !hasMobileFilters) setMobileFiltersOpen(false);
  }, [isPhone, hasMobileFilters]);
  const leaderboardFilters = (
    <div className={isPhone ? styles.filters : 'ml-auto flex flex-wrap items-center justify-end gap-y-2'}>
      <div className={styles.filterClause}>
        <ArenaDashboardTagPicker
          topic={leaderboardTopic}
          timeframe={leaderboardTimeframe}
          reach={leaderboardReach}
          onTopic={(topic) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set('tag', topic ?? '');
            if (!topic && leaderboardTimeframe === TIMEFRAME.ALL_TIME) params.set('timeframe', TIMEFRAME.THIS_MONTH);
            router.push(getArenaTabUrl('dashboard', params));
          }}
        />
      </div>
      <div className={styles.filterClause}>
        <ArenaTimeframePicker
          value={leaderboardTimeframe}
          available={leaderboardTimeframes}
          onChange={(timeframe) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set('timeframe', timeframe);
            router.push(getArenaTabUrl('dashboard', params));
          }}
        />
      </div>
      <div className={styles.filterClause}>
        <ArenaReachPicker
          value={leaderboardReach}
          lowercase={false}
          options={ARENA_REACH_MENU_OPTIONS}
          onChange={(reach) => {
            const applyReach = () => {
              const params = new URLSearchParams(searchParams.toString());
              params.set('reach', reach);
              router.push(getArenaTabUrl('dashboard', params));
            };
            if (reach === REACH.ALL) applyReach();
            else requireAuth(applyReach);
          }}
        />
      </div>
      <div>
        <ArenaResetButton
          onReset={() => {
            setPostCoverage('replies');
            router.push(getArenaTabUrl('dashboard', new URLSearchParams()));
          }}
        />
      </div>
    </div>
  );
  return (
    <>
      <MobileHeader
        showLeftButton={isPhone && hasMobileFilters}
        showRightButton={false}
        onLeftIconClick={() => setMobileFiltersOpen(true)}
      />
      {tab === 'dashboard' && isPhone && (
        <ArenaMobileFilters
          open={mobileFiltersOpen}
          onOpenChange={setMobileFiltersOpen}
          title="Ranking"
          label="Leaderboard filters"
        >
          {leaderboardFilters}
        </ArenaMobileFilters>
      )}
      <ContentLayout
        renderMobileHeader={false}
        showLeftSidebar={false}
        showRightSidebar={false}
        showLeftMobileButton={false}
        showRightMobileButton={false}
        className="overflow-visible pb-24 has-[[data-arena-graph]]:pb-6 max-sm:overflow-x-clip sm:has-[[data-arena-view=graph]]:pb-0 lg:pb-12"
        classNameWrapperContent="gap-0 lg:overflow-visible"
        disableWideShellLayout
      >
        <Tabs
          value={tab}
          onValueChange={(value) => router.push(getArenaTabUrl(value as ArenaTab, searchParams))}
          className="w-full gap-0"
        >
          <div
            data-arena-navigation
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 sm:flex-nowrap"
          >
            <TabsList
              ref={tabsRef}
              aria-label="Arena views"
              className="w-max max-w-full shrink-0 overflow-x-auto motion-safe:scroll-smooth"
            >
              <TabsTrigger value="dashboard" className="flex-none px-4 focus-visible:ring-0">
                <LayoutDashboard aria-hidden="true" />
                Leaderboard
              </TabsTrigger>
              <TabsTrigger value="arena" className="flex-none px-4 focus-visible:ring-0">
                <Orbit aria-hidden="true" />
                Arena
              </TabsTrigger>
              <TabsTrigger value="graph" className="flex-none px-4 focus-visible:ring-0">
                <Waypoints aria-hidden="true" />
                Graph
              </TabsTrigger>
              <TabsTrigger value="awards" className="flex-none px-4 focus-visible:ring-0">
                <Trophy aria-hidden="true" />
                Awards
                {newAwards > 0 && (
                  <Badge
                    variant="secondary"
                    aria-label={`${newAwards} new awards`}
                    className="rounded-full bg-brand text-brand-foreground"
                  >
                    {newAwards > 99 ? '99+' : newAwards}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
            {tab === 'dashboard' && !isPhone && leaderboardFilters}
            <div
              ref={setControlsTarget}
              hidden={tab === 'awards' ? isMobile : !showControls || isPhone}
              className="ml-auto min-w-0 flex-[0_1_auto]"
            />
          </div>
          <TabsContent value="dashboard" inert={isPhone && mobileFiltersOpen}>
            <ArenaDashboard
              key={JSON.stringify([currentUserPubky, leaderboardReach, leaderboardTimeframe, leaderboardTopic])}
              timeframe={leaderboardTimeframe}
              reach={leaderboardReach}
              topic={leaderboardTopic}
              coverage={postCoverage}
              onCoverageChange={setPostCoverage}
            />
          </TabsContent>
          <TabsContent
            value={showControls ? tab : 'arena'}
            className="pt-6 sm:pt-10 sm:has-[[data-arena-view=graph]]:pt-0"
          >
            <Arena
              selectedView={tab === 'graph' ? 'graph' : 'arena'}
              controlsTarget={controlsTarget}
              mobileFiltersOpen={mobileFiltersOpen}
              onMobileFiltersOpenChange={setMobileFiltersOpen}
            />
          </TabsContent>
          <TabsContent value="awards" className="pt-6">
            <AwardsPage controlsTarget={isMobile ? undefined : controlsTarget} />
          </TabsContent>
        </Tabs>
      </ContentLayout>
    </>
  );
}
