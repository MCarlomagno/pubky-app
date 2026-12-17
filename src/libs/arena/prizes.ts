export type PrizeWeights = { clarity: number; accuracy: number; originality: number };

/** Public editorial content only. Never commit contact, verification or payment details. */
export interface PrizeChallenge {
  tag: string;
  startsAt: string;
  endsAt: string;
  amount: number;
  /** A preview uses translated sample copy and never promises a payout. */
  brief: {
    title: string;
    description: string;
    sponsor: string;
    eligibility: string;
    judging: PrizeWeights | string;
    rulesUrl: string;
  } | null;
}

export interface PrizeResult {
  month: string;
  tag: string;
  amount: number;
  winner: {
    name: string;
    postId: string;
    title: string;
    reason: string;
    imageAlt?: string;
  };
}

// Replace with the approved brief for each round. Set to null between challenges.
export const monthlyPrize: PrizeChallenge | null = {
  tag: 'freedom',
  startsAt: '2026-12-01T00:00:00Z',
  endsAt: '2026-12-31T18:00:00Z',
  amount: 50000,
  brief: null,
};

// Newest first. Month is YYYY-MM. Only publish confirmed, opted-in winners.
export const pastWinners: PrizeResult[] = [];

export const previewWeights: PrizeWeights = { clarity: 40, accuracy: 30, originality: 30 };

// These public posts illustrate the preview. The selections and amounts are examples.
export const sampleWinners: PrizeResult[] = [
  {
    month: '2026-11',
    tag: 'bitcoin',
    amount: 50000,
    winner: {
      name: 'Corey Phillips',
      title: 'Pubky Wallet',
      reason: 'Corey introduced his Lightning-first Bitcoin wallet with a well-timed joke about browser security.',
      postId: 'q9x5sfjbpajdebk45b9jashgb86iem7rnwpmu16px3ens63xzwro:00361E60MAKK0',
    },
  },
  {
    month: '2026-10',
    tag: 'pubkygram',
    amount: 75000,
    winner: {
      name: 'aintnostressin',
      title: 'Can you feel the cold?',
      reason: 'The frost looks so crisp you can almost hear it crunch underfoot.',
      imageAlt: 'A lone tree in a frost-covered field, backlit by sunlight through the fog.',
      postId: '59w4pmgjze54dd4iim7ahd6wx8q33gnqj5kk4k4uuudt46idy5by:0035XK2E8RZZ0',
    },
  },
  {
    month: '2026-09',
    tag: 'pubky',
    amount: 25000,
    winner: {
      name: 'PastaGringo 🇫🇷',
      title: 'Cloudky, a Pubky homeserver that is actually yours ?',
      reason: 'PastaGringo allows you to take your data with you for €12 a month.',
      imageAlt: 'Cloudky cover with the words “Your homeserver. Your key. Your exit.”',
      postId: 'w3ase343kdnbtp4y3x69qd1qyt8peyrdtkhf671ujucc9i8fge6y:0035NP925DNX0',
    },
  },
];

export function prizePhase(challenge: PrizeChallenge, now: number) {
  if (!challenge.brief) return 'preview';
  if (now < Date.parse(challenge.startsAt)) return 'upcoming';
  const remaining = Date.parse(challenge.endsAt) - now;
  if (remaining <= 0) return 'judging';
  return remaining <= 48 * 60 * 60 * 1000 ? 'finalDays' : 'live';
}
