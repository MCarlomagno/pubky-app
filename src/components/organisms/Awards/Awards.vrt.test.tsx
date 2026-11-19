import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { type AwardSnapshot } from '@/libs/awards/awards';
import { ProfilePageHeader } from '@/organisms/ProfilePageHeader/ProfilePageHeader';
import { matchVrtFrameScreenshot, renderForVRT } from '@/test-utils/vrt';
import { VRT_VIEWPORT_DESKTOP, VRT_VIEWPORT_MOBILE } from '@/test-utils/vrt.viewports';
import { AwardCard } from './AwardCard';
import { AwardNotifications } from './AwardNotifications';
import { AwardsContent } from './AwardsContent';
import { AwardsPage } from './AwardsPage';
import { RecognizeForm } from './RecognizeForm';

const data = vi.hoisted(() => {
  const user = 'a'.repeat(52);
  return {
    user,
    profileName: 'Alex',
    search: 'tab=awards',
    state: {
      awards: ['contender', 'explorer', 'good-sport'].map((badge, index) => ({
        version: 1,
        id: `award${index}`,
        badge,
        source: index === 2 ? 'user' : 'arena',
        method: index === 2 ? 'user' : 'automatic',
        issuer: index === 2 ? 'b'.repeat(52) : 'arena:fixture',
        recipient: user,
        reason: 'A contribution worth keeping.',
        issuedAt: 1700000000000,
        definitionVersion: 1,
      })),
      issued: [],
      choices: { award0: 'accepted', award1: 'accepted', award2: 'accepted' },
      worn: ['award0', 'award1', 'award2'],
      revision: 1,
      remaining: 1,
      resetsAt: 1800000000000,
      checkedAt: 1700000000000,
      progress: { contender: { posts: 3, replies: 3, tags: 3 }, 'conversation-starter': 1, explorer: 5 },
    } as AwardSnapshot,
  };
});
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(data.search),
}));
vi.mock('@/organisms/DialogNewPost/DialogNewPost', () => ({ DialogNewPost: () => null }));
vi.mock('@/hooks/useAwards/useAwards', () => ({
  useAwards: () => ({
    state: data.state,
    error: '',
    pending: false,
    busy: false,
    isOwn: true,
    canCheck: true,
    dismissNotification: vi.fn(),
    markSeen: vi.fn(),
    choose: vi.fn(),
    commit: vi.fn(),
    check: vi.fn(),
  }),
}));
vi.mock('@/stores/auth/auth.store', () => ({
  useAuthStore: (selector: (s: { currentUserPubky: string }) => unknown) => selector({ currentUserPubky: data.user }),
}));
vi.mock('@/hooks/useRequireAuth/useRequireAuth', () => ({ useRequireAuth: () => ({ requireAuth: vi.fn() }) }));
vi.mock('@/hooks/useUserProfile/useUserProfile', () => ({
  useUserProfile: () => ({ profile: { name: data.profileName } }),
}));
vi.mock('@/hooks/useTtlSubscription/useTtlSubscription', () => ({ useTtlSubscription: () => ({ ref: null }) }));
vi.mock('@/organisms/ProfileMenuActions/ProfileMenuActions', () => ({
  ProfileMenuActions: ({ trigger }: { trigger: React.ReactNode }) => trigger,
}));
vi.mock('@/molecules/PostText/PostText', () => ({ PostText: ({ content }: { content: string }) => <p>{content}</p> }));
vi.mock('@/organisms/AvatarWithFallback/AvatarWithFallback', () => ({
  AvatarWithFallback: ({ className }: { className: string }) => (
    <div
      className={`${className} flex items-center justify-center rounded-full bg-[#c8ff00] text-3xl font-bold text-black`}
    >
      A
    </div>
  ),
}));
describe('Arena awards visual integration', () => {
  it('shows vertically aligned status labels and muted inactive recognition rows', async () => {
    await renderForVRT(
      <div className="grid grid-cols-3 p-12">
        <AwardCard badge="made-it-click" status="worn" given onClick={() => {}} />
        <AwardCard badge="changed-my-mind" unearned onClick={() => {}} />
        <AwardCard badge="contender" status="visible" onClick={() => {}} />
      </div>,
      { viewport: VRT_VIEWPORT_DESKTOP },
    );
    const card = page.getByRole('button', { name: 'Made It Click', exact: true });
    await expect.element(card.getByLabelText('Earned', { exact: true })).toBeVisible();
    await expect.element(card.getByLabelText('Wearing', { exact: true })).toBeVisible();
    await expect.element(card.getByLabelText('Given', { exact: true })).toBeVisible();
    const received = card.getByLabelText('Earned', { exact: true }).element().getBoundingClientRect();
    const wearing = card.getByLabelText('Wearing', { exact: true }).element().getBoundingClientRect();
    const given = card.getByLabelText('Given', { exact: true }).element().getBoundingClientRect();
    expect(wearing.top).toBeGreaterThan(received.bottom);
    expect(given.top).toBeGreaterThan(wearing.bottom);
    expect(wearing.left).toBe(received.left);
    expect(given.left).toBe(received.left);
    await matchVrtFrameScreenshot('awards-status-rows');
  });
  for (const [name, viewport] of [
    ['desktop', VRT_VIEWPORT_DESKTOP],
    ['mobile', VRT_VIEWPORT_MOBILE],
  ] as const) {
    it(`given recipient ${name}`, async () => {
      const issued = data.state.issued;
      const search = data.search;
      data.profileName = 'Robin Alexandra Taylor';
      data.search = 'tab=awards&awardsView=awarded';
      data.state.issued = [
        {
          ...data.state.awards[2],
          id: 'given1',
          badge: 'built-on-this',
          issuer: data.user,
          recipient: 'b'.repeat(52),
        },
      ];
      try {
        await renderForVRT(
          <div className="p-6 lg:p-12">
            <AwardsPage />
          </div>,
          { viewport },
        );
        const card = page.getByRole('button', { name: 'Built on This', exact: true });
        const given = card.getByLabelText('Given to Robin Alexandra Taylor', { exact: true });
        await expect.element(given).toBeVisible();
        await expect.element(card.getByLabelText('Given', { exact: true })).not.toBeInTheDocument();
        const cardBounds = card.element().getBoundingClientRect();
        const givenBounds = given.element().getBoundingClientRect();
        expect(givenBounds.left).toBeGreaterThanOrEqual(cardBounds.left);
        expect(givenBounds.right).toBeLessThanOrEqual(cardBounds.right);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport.width);
        await matchVrtFrameScreenshot(`awards-given-recipient-${name}`);
      } finally {
        data.state.issued = issued;
        data.search = search;
        data.profileName = 'Alex';
      }
    });

    it(`achievement progress ${name}`, async () => {
      data.search = 'tab=awards&badge=conversation-starter';
      await renderForVRT(
        <div className="p-6">
          <AwardsPage />
        </div>,
        { viewport },
      );
      await expect
        .element(page.getByRole('progressbar', { name: 'People who replied' }))
        .toHaveAttribute('aria-valuenow', '20');
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport.width);
      await matchVrtFrameScreenshot(`awards-progress-${name}`);
    });
    it(`notifications ${name}`, async () => {
      const choices = data.state.choices;
      const worn = data.state.worn;
      data.state.choices = {};
      data.state.worn = [];
      try {
        await renderForVRT(
          <div className="mx-auto max-w-3xl p-4">
            <AwardNotifications />
          </div>,
          { viewport },
        );
        await expect.element(page.getByRole('region', { name: 'Award notifications' })).toBeVisible();
        await matchVrtFrameScreenshot(`awards-notifications-${name}`);
        await page.getByRole('button', { name: 'Hide', exact: true }).first().click();
        await expect.element(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
        await matchVrtFrameScreenshot(`awards-hide-confirmation-${name}`);
      } finally {
        data.state.choices = choices;
        data.state.worn = worn;
      }
    });
    it(`hidden collection ${name}`, async () => {
      const choices = data.state.choices;
      const worn = data.state.worn;
      data.state.choices = { award0: 'hidden' };
      data.state.worn = [];
      try {
        await renderForVRT(<AwardsContent open />, { viewport });
        await page.getByRole('radio', { name: 'Earned', exact: true }).click();
        await expect.element(page.getByText('HIDDEN', { exact: true })).toBeVisible();
        const hiddenCard = page.getByRole('button', { name: 'Contender', exact: true });
        hiddenCard.element().scrollIntoView({ block: 'center' });
        await expect.element(hiddenCard.getByLabelText('Hidden', { exact: true })).toBeVisible();
        expect(getComputedStyle(hiddenCard.getByRole('img').element()).opacity).toBe('0.5');
        await matchVrtFrameScreenshot(`awards-hidden-${name}`);
      } finally {
        data.state.choices = choices;
        data.state.worn = worn;
      }
    });
    it(`gallery ${name}`, async () => {
      data.search = 'tab=awards';
      await renderForVRT(
        <div className="p-6 lg:p-12">
          <AwardsPage />
        </div>,
        { viewport },
      );
      await expect.element(page.getByRole('button', { name: 'Contender', exact: true })).toBeVisible();
      await expect.element(page.getByRole('radiogroup', { name: 'Awards view' })).toBeVisible();
      await expect
        .element(page.getByRole('radio', { name: 'All', exact: true }))
        .toHaveAttribute('aria-checked', 'true');
      await expect.element(page.getByRole('radio', { name: 'Earned', exact: true })).toBeVisible();
      await expect.element(page.getByRole('radio', { name: 'Given', exact: true })).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport.width);
      await matchVrtFrameScreenshot(`awards-gallery-${name}`);
    });
    it(`recognition details ${name}`, async () => {
      data.search = 'tab=awards&award=award2';
      await renderForVRT(
        <div className="p-6">
          <AwardsPage />
        </div>,
        { viewport },
      );
      const received = page.getByLabelText('Earned', { exact: true });
      await expect.element(received).toBeVisible();
      await expect.element(page.getByLabelText('Wearing', { exact: true })).toBeVisible();
      await expect.element(page.getByLabelText('Not given', { exact: true })).toBeVisible();
      const earnedBounds = received.element().getBoundingClientRect();
      const wearingBounds = page.getByLabelText('Wearing', { exact: true }).element().getBoundingClientRect();
      const givenBounds = page.getByLabelText('Not given', { exact: true }).element().getBoundingClientRect();
      if (name === 'desktop') {
        expect(wearingBounds.top).toBe(earnedBounds.top);
        expect(givenBounds.top).toBe(earnedBounds.top);
        const metadataGap = parseFloat(
          getComputedStyle(page.getByRole('definition').elements()[0].parentElement!.parentElement!).columnGap,
        );
        expect(wearingBounds.left - earnedBounds.right).toBe(metadataGap);
        expect(givenBounds.left - wearingBounds.right).toBe(metadataGap);
      }
      const description = received.element().parentElement?.parentElement?.previousElementSibling;
      expect(received.element().getBoundingClientRect().top).toBeGreaterThan(
        description!.getBoundingClientRect().bottom,
      );
      await expect
        .element(page.getByRole('button', { name: 'Hide', exact: true }))
        .toHaveAttribute('data-variant', 'outline');
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport.width);
      await matchVrtFrameScreenshot(`awards-recognition-details-${name}`);
    });
    it(`recognition ${name}`, async () => {
      data.search = `tab=awards&recognize=${'b'.repeat(52)}%3Apost1`;
      await renderForVRT(
        <div className="p-6 lg:p-12">
          <AwardsPage />
        </div>,
        { viewport },
      );
      await expect.element(page.getByRole('button', { name: 'Send Award' })).toBeVisible();
      await matchVrtFrameScreenshot(`awards-recognize-${name}`);
    });
    it(`profile with three badges ${name}`, async () => {
      await renderForVRT(
        <div className="p-5 lg:p-12">
          <ProfilePageHeader
            userId={data.user}
            isOwnProfile={false}
            profile={{
              name: 'Alex',
              publicKey: data.user,
              emoji: '🌴',
              status: '🌴 Exploring',
              bio: 'Curious minds make good company.',
              link: '',
            }}
            actions={{ onCopyLink: () => {}, followLoadingAction: null }}
          />
        </div>,
        { viewport },
      );
      const badges = document.querySelector('[aria-label="Worn awards"]')!;
      const status = document.querySelector('[aria-label$=" status"]')!;
      expect(badges.getBoundingClientRect().left).toBeGreaterThan(status.getBoundingClientRect().right);
      expect(
        Math.abs(
          badges.getBoundingClientRect().top +
            badges.getBoundingClientRect().height / 2 -
            status.getBoundingClientRect().top -
            status.getBoundingClientRect().height / 2,
        ),
      ).toBeLessThan(2);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport.width);
      await matchVrtFrameScreenshot(`awards-profile-${name}`);
    });
  }
});

it('updates the optional artifact field when selecting Built on This', async () => {
  await renderForVRT(<RecognizeForm onComplete={() => {}} postId={`${'b'.repeat(52)}:post1`} />, {
    viewport: VRT_VIEWPORT_DESKTOP,
  });
  await page.getByText('Built on This', { exact: true }).click();
  await expect.element(page.getByLabelText('Link (optional)')).toBeVisible();
});
