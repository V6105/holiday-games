// The Holiday Corner game list: used by the home page cards and the routes.

export type HolidayGame = {
  /** URL segment. */
  slug: string
  title: string
  emoji: string
  blurb: string
  /** Tailwind gradient for the card picture. */
  tint: string
  /** Best-score id to show on the card (see shared.readBest), if the game keeps one. */
  bestId?: string
  /** Smallest valid stored best (1 for move counts, where lower is better). */
  bestMin?: number
  formatBest?: (value: number) => string
  /** Level games: shown on the card instead of a best score. */
  puzzle?: { difficulty: string; modes: string }
}

export const HOLIDAY_GAMES: HolidayGame[] = [
  {
    slug: 'jingle-beat',
    title: 'Jingle Beat',
    emoji: '🥁🔔',
    blurb: 'Hit the falling bells on the beat and keep your combo alive.',
    tint: 'from-violet-900 to-fuchsia-700',
    bestId: 'jingleBeat',
    formatBest: (value) => `${value.toLocaleString()} pts`,
  },
  {
    slug: 'find-santa',
    title: 'Find Santa',
    emoji: '🎅🔎',
    blurb: 'Spot the wanted face in a crowd of look-alikes before time runs out.',
    tint: 'from-emerald-900 to-emerald-600',
    bestId: 'findSanta',
    formatBest: (value) => `${value.toLocaleString()} pts`,
  },
  {
    slug: 'candy-tilt',
    title: 'Candy Tilt',
    emoji: '🍬🫙',
    blurb: 'Tilt the board and roll the candy into the jar without dropping it.',
    tint: 'from-pink-800 to-rose-500',
    bestId: 'candyTilt',
    formatBest: (value) => `${value.toLocaleString()} pts`,
  },
  {
    slug: 'title-detective', title: 'North Pole Title Detective', emoji: '🔎',
    blurb: 'Check a filing against the original papers and find the two mistakes.',
    tint: 'from-amber-900 to-amber-700', puzzle: { difficulty: 'Hard', modes: 'Daily cases' },
  },
  {
    slug: 'gift-catcher',
    title: 'Gift Catcher',
    emoji: '🎅📂',
    blurb: 'Catch the clean property documents, dodge the red flags.',
    tint: 'from-sky-900 to-sky-700',
    bestId: 'giftCatcher',
    formatBest: (v) => `${v} pts`,
  },
  {
    slug: 'sleigh-run',
    title: 'Sleigh Run',
    emoji: '🛷⭐',
    blurb: 'Jump over chimneys and snowmen, collect the stars.',
    tint: 'from-indigo-900 to-indigo-600',
    bestId: 'sleighRun',
    formatBest: (v) => `${v} pts`,
  },
  {
    slug: 'ice-rink-showdown',
    title: 'Ice Rink Showdown',
    emoji: '🏒',
    blurb: 'Bank shots off the rails and beat three computer opponents in air hockey.',
    tint: 'from-sky-950 to-cyan-600',
    bestId: 'iceRinkShowdown',
    formatBest: (value) => `${value} ${value === 1 ? 'win' : 'wins'}`,
  },
  {
    slug: 'wrap-it-right', title: 'Wrap It Right', emoji: '🎁',
    blurb: 'Rotate irregular gifts and pack them around blocked spaces in a single box.',
    tint: 'from-emerald-950 to-emerald-600', puzzle: { difficulty: 'Medium to hard', modes: '3 boxes' },
  },
  {
    slug: 'ornament-pop',
    title: 'Ornament Pop',
    emoji: '🎄✨',
    blurb: 'Pop the ornaments before they vanish. Watch out for coal!',
    tint: 'from-green-900 to-green-600',
    bestId: 'ornamentPop',
    formatBest: (v) => `${v} pts`,
  },
  {
    slug: 'reindeer-rally',
    title: 'Reindeer Rally',
    emoji: '🏁',
    blurb: 'Race seven icy tracks and chase the ghost of your best lap.',
    tint: 'from-teal-950 to-emerald-600',
    bestId: 'reindeerRally',
    formatBest: (ms) => `${(ms / 1000).toFixed(2)} s`,
  },
  {
    slug: 'santas-workshop', title: 'Santa’s Workshop', emoji: '🛠️',
    blurb: 'Schedule overlapping orders across three stations and beat every shipping deadline.',
    tint: 'from-orange-950 to-orange-700', puzzle: { difficulty: 'Very hard', modes: '3 schedules' },
  },
  {
    slug: 'snowball-toss',
    title: 'Snowball Toss',
    emoji: '❄️🎯',
    blurb: 'Pull back, aim and throw snowballs at moving targets.',
    tint: 'from-cyan-800 to-cyan-500',
    bestId: 'snowballToss',
    formatBest: (v) => `${v} pts`,
  },
  {
    slug: 'memory-match',
    title: 'Memory Match',
    emoji: '🔔🔔',
    blurb: 'Flip the cards and find every festive pair.',
    tint: 'from-emerald-800 to-emerald-500',
    bestId: 'memoryMatch:easy',
    bestMin: 1,
    formatBest: (v) => `${v} moves (Easy)`,
  },
  {
    slug: 'north-pole-pinball',
    title: 'North Pole Pinball',
    emoji: '🕹️',
    blurb: 'Build combos in a three-ball round and light the holiday targets for multiball.',
    tint: 'from-slate-950 to-teal-700',
    bestId: 'northPolePinball',
    formatBest: (value) => `${value.toLocaleString()} pts`,
  },
  {
    slug: 'route-planner', title: 'Santa’s Route Planner', emoji: '🛷',
    blurb: 'Deliver every gift before its deadline using one-way roads and a limited fuel budget.',
    tint: 'from-sky-900 to-cyan-700', puzzle: { difficulty: 'Hard', modes: '3 routes' },
  },
  {
    slug: 'gift-stack',
    title: 'Gift Stack',
    emoji: '🎁🎁',
    blurb: 'Drop swinging gift boxes and build the tallest tower.',
    tint: 'from-rose-700 to-red-500',
    bestId: 'giftStack',
    formatBest: (v) => `${v} ${v === 1 ? 'box' : 'boxes'}`,
  },
  {
    slug: 'aurora-rescue',
    title: 'Aurora Rescue',
    emoji: '🛩️',
    blurb: 'Fly through shifting winds, rescue stranded elves, and land before the storm.',
    tint: 'from-indigo-950 to-teal-700',
    bestId: 'auroraRescue',
    formatBest: (value) => `${value.toLocaleString()} pts`,
  },
  {
    slug: 'missing-gift', title: 'The Missing Gift', emoji: '🕵️',
    blurb: 'Build a timeline from witness statements and deduce who packed each gift.',
    tint: 'from-fuchsia-950 to-rose-700', puzzle: { difficulty: 'Hard', modes: '2 mysteries' },
  },
  {
    slug: 'slide-puzzle',
    title: 'Slide Puzzle',
    emoji: '🧩🌟',
    blurb: 'Slide the tiles back to complete the holiday picture.',
    tint: 'from-amber-700 to-amber-500',
    // the game opens on the first picture, so show that picture's best
    bestId: 'slidePuzzle:gifts',
    bestMin: 1,
    formatBest: (v) => `${v} moves (Christmas Gifts)`,
  },
  {
    slug: 'frosted-blueprint', title: 'Frosted Blueprint', emoji: '❄️',
    blurb: 'Use number clues to reveal hidden pictures on grids from 5×5 to 15×15.',
    tint: 'from-blue-950 to-blue-600', puzzle: { difficulty: 'Medium to hard', modes: '3 blueprints' },
  },
  {
    slug: 'decorate-tree',
    title: 'Decorate the Tree',
    emoji: '🎄🖌️',
    blurb: 'No score, just fun: decorate your own tree and download it.',
    tint: 'from-teal-800 to-teal-500',
  },
]
