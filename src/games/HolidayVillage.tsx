import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Crown, LayoutGrid, Medal, Play } from 'lucide-react'
import { HOLIDAY_GAMES } from './games'
import { formatBoardScore, type Standing } from './leaderboard'
import { nextCelebration } from './villageDay'
import './village.css'

// The village at the top of the Holiday Corner: a snowy town whose buildings open games.
// Drawn in code (no image downloads). Only small, cheap things move, and they stop when
// the village is scrolled out of view or the user prefers reduced motion.
// It always fits the page: three layouts of the same buildings, never a sideways scroll.

const HERO_GAME = HOLIDAY_GAMES.find((game) => game.slug === 'gift-catcher')!

/** Width of the drawn scenery; narrower layouts show its middle. */
const SCENE_W = 1280
const pct = (value: number, of: number) => `${(value / of) * 100}%`

// ---------------------------------------------------------------- drawing pieces
// Every building is drawn around (0, 0) = the middle of its base on the snow.

const BULBS = ['#ff6b6b', '#ffd166', '#7bdff2', '#9be58a']

function Lights({ from, to, count, sag = 8 }: { from: [number, number]; to: [number, number]; count: number; sag?: number }) {
  const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + sag * 2]
  const at = (t: number, axis: 0 | 1) => (1 - t) ** 2 * from[axis] + 2 * (1 - t) * t * middle[axis] + t ** 2 * to[axis]
  return (
    <g>
      <path d={`M${from} Q${middle} ${to}`} fill="none" stroke="#25304f" strokeWidth="1.5" />
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count
        return <circle key={i} className={i % 2 ? 'village-bulb village-bulb-late' : 'village-bulb'} cx={at(t, 0)} cy={at(t, 1) + 2} r="3.2" fill={BULBS[i % BULBS.length]} />
      })}
    </g>
  )
}

function Win({ x, y, w = 20, h = 24 }: { x: number; y: number; w?: number; h?: number }) {
  return (
    <g transform={`translate(${x - w / 2} ${y})`}>
      <rect width={w} height={h} rx="2" fill="#ffd27a" stroke="#3a2f45" strokeWidth="2.5" />
      <path d={`M${w / 2} 0V${h}M0 ${h / 2}H${w}`} stroke="#3a2f45" strokeWidth="1.8" />
      <path d={`M-3 ${h + 2}H${w + 3}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </g>
  )
}

function Door({ x = 0, w = 26, h = 40, color = '#7a2f35' }: { x?: number; w?: number; h?: number; color?: string }) {
  return (
    <g>
      <path d={`M${x - w / 2} 0V${-h + 8}Q${x} ${-h - 6} ${x + w / 2} ${-h + 8}V0Z`} fill={color} stroke="#2c2340" strokeWidth="2.5" />
      <circle cx={x + w / 4} cy={-h / 2 + 2} r="2" fill="#ffd27a" />
    </g>
  )
}

/** Walls with a pitched, snow-covered roof. */
function House({ w, h, roof, wall, roofColor, children }: { w: number; h: number; roof: number; wall: string; roofColor: string; children?: ReactNode }) {
  const edge = w / 2 + 9
  return (
    <g>
      <rect x={-w / 2} y={-h} width={w} height={h} fill={wall} />
      <rect x={w / 2 - 14} y={-h} width="14" height={h} fill="#1b1f45" opacity=".14" />
      <path d={`M${-edge} ${-h}L0 ${-h - roof}L${edge} ${-h}Z`} fill={roofColor} />
      <path d={`M${-edge} ${-h - 2}L0 ${-h - roof - 2}L${edge} ${-h - 2}`} fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      {children}
    </g>
  )
}

function Chimney({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 9} y={y} width="18" height="34" fill="#8d4a45" />
      <path d={`M${x - 11} ${y}H${x + 11}`} stroke="#fff" strokeWidth="7" strokeLinecap="round" />
    </g>
  )
}

function Gift({ x, y, s, color, ribbon }: { x: number; y: number; s: number; color: string; ribbon: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-s / 2} y={-s} width={s} height={s} rx="2" fill={color} />
      <path d={`M0 ${-s}V0M${-s / 2} ${-s * 0.6}H${s / 2}`} stroke={ribbon} strokeWidth={s / 6} />
      <path d={`M0 ${-s}q${-s / 2} ${-s / 2} ${-s / 8} ${-s / 2}T0 ${-s}q${s / 2} ${-s / 2} ${s / 8} ${-s / 2}T0 ${-s}`} fill={ribbon} />
    </g>
  )
}

function Pine({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-4" y="-12" width="8" height="12" fill="#5b3d3a" />
      <path d="M0-78L22-42H12L28-10H-28L-12-42H-22Z" fill="#23555c" />
      <path d="M0-78L12-58Q4-54 0-60Q-5-53-12-58ZM12-42L20-27Q8-22 0-29Q-9-22-20-27L-12-42Z" fill="#eef5ff" />
    </g>
  )
}

function Lamp({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy="-66" r="24" fill="#ffdf9a" opacity=".22" />
      <path d="M0 0V-58" stroke="#27304f" strokeWidth="5" strokeLinecap="round" />
      <path d="M-8-58H8L6-76H-6Z" fill="#ffdf9a" stroke="#27304f" strokeWidth="2.5" />
      <path d="M-9-78H9" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </g>
  )
}

// ---------------------------------------------------------------- places

type Place = {
  slug: string
  /** What the sign says; `game` is shown instead while the place is hovered or focused. */
  place: string
  game: string
  /** Clickable box around the drawing. */
  w: number
  h: number
  /** Top of the chimney, where smoke rises. */
  smoke?: [number, number]
  art: ReactNode
}

const PLACES: Place[] = [
  {
    slug: 'find-santa', place: 'Lighthouse', game: 'Find Santa', w: 100, h: 200,
    art: (
      <g>
        <path d="M-30 0L-20-142H20L30 0Z" fill="#f4ecea" />
        <path d="M-28-28L-25-66H25L28-28ZM-22.5-100L-20-136H20L22.5-100Z" fill="#c4504c" />
        <rect x="-19" y="-178" width="38" height="34" fill="#ffd27a" stroke="#2c2340" strokeWidth="3" />
        <path d="M-26-144H26" stroke="#2c2340" strokeWidth="6" strokeLinecap="round" />
        <path d="M-26-178Q0-212 26-178Z" fill="#fff" />
        <Door w={20} h={26} />
      </g>
    ),
  },
  {
    slug: 'frosted-blueprint', place: 'Design Studio', game: 'Frosted Blueprint', w: 130, h: 150, smoke: [34, -146],
    art: (
      <g>
        <Chimney x={34} y={-140} />
        <House w={112} h={80} roof={54} wall="#7fa9b8" roofColor="#33566e">
          <rect x="-40" y="-64" width="42" height="42" rx="2" fill="#2d5fa8" stroke="#2c2340" strokeWidth="2.5" />
          <path d="M-34-32V-48L-19-58L-4-48V-32ZM-24-32V-42H-14V-32" fill="none" stroke="#dcebff" strokeWidth="2" />
          <Door x={30} h={42} color="#e0a33e" />
          <circle cy="-100" r="10" fill="#ffd27a" stroke="#2c2340" strokeWidth="2.5" />
        </House>
      </g>
    ),
  },
  {
    slug: 'title-detective', place: 'Registry Office', game: 'Title Detective', w: 160, h: 158,
    art: (
      <g>
        <House w={138} h={92} roof={48} wall="#e6d3c0" roofColor="#a8484a">
          <circle cy="-112" r="12" fill="#fff" stroke="#2c2340" strokeWidth="2.5" />
          <path d="M0-119V-112L5-109" fill="none" stroke="#2c2340" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="-69" y="-92" width="138" height="12" fill="#c9ad93" />
          <Win x={-34} y={-68} h={30} />
          <Win x={34} y={-68} h={30} />
          <Door w={28} h={50} color="#36506f" />
          {[-60, -17, 17, 60].map(x => <rect key={x} x={x - 5} y="-80" width="10" height="76" fill="#fbf4ec" />)}
          <path d="M-76-3H76" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
        </House>
      </g>
    ),
  },
  {
    slug: 'decorate-tree', place: 'Town Tree', game: 'Decorate the Tree', w: 130, h: 165,
    art: (
      <g>
        <rect x="-9" y="-18" width="18" height="18" fill="#5b3d3a" />
        <path d="M0-150L34-96H20L50-52H30L62-14H-62L-30-52H-50L-20-96H-34Z" fill="#2c7a5b" />
        <path d="M0-150L16-125Q6-119 0-126Q-6-119-16-125Z" fill="#eef5ff" />
        <Lights from={[-26, -98]} to={[26, -98]} count={5} sag={5} />
        <Lights from={[-40, -56]} to={[40, -56]} count={7} sag={6} />
        <Lights from={[-52, -20]} to={[52, -20]} count={9} sag={4} />
        <path d="M0-168L4.5-155H18L7-147L11-134L0-142L-11-134L-7-147L-18-155H-4.5Z" fill="#ffd166" />
      </g>
    ),
  },
  {
    slug: 'north-pole-pinball', place: 'Arcade', game: 'North Pole Pinball', w: 150, h: 156,
    art: (
      <g>
        <rect x="-66" y="-102" width="132" height="102" fill="#6b4a86" />
        <path d="M-70-104H70" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
        <rect x="-50" y="-146" width="100" height="34" rx="7" fill="#25204a" stroke="#ff8fab" strokeWidth="3" />
        <text y="-123" textAnchor="middle" fontSize="19" fontWeight="800" letterSpacing="2" fill="#ffe08a">PLAY</text>
        <Lights from={[-64, -94]} to={[64, -94]} count={9} sag={4} />
        <rect x="-54" y="-72" width="42" height="50" rx="3" fill="#7bdff2" stroke="#2c2340" strokeWidth="2.5" />
        <circle cx="-40" cy="-54" r="6" fill="#ff6b6b" /><circle cx="-26" cy="-46" r="6" fill="#ffd166" /><path d="M-46-30L-36-34M-20-30L-30-34" stroke="#2c2340" strokeWidth="4" strokeLinecap="round" />
        <Door x={26} w={38} h={56} color="#ff8fab" />
      </g>
    ),
  },
  {
    slug: 'missing-gift', place: 'Snowy Inn', game: 'The Missing Gift', w: 122, h: 172, smoke: [-28, -166],
    art: (
      <g>
        <Chimney x={-28} y={-160} />
        <House w={102} h={106} roof={50} wall="#d98f6a" roofColor="#5a3a4e">
          <path d="M-51-54H51M-20-106V-54M20-106V-54" stroke="#6b3f3a" strokeWidth="5" />
          <Win x={-35} y={-94} w={18} />
          <Win x={0} y={-94} w={18} />
          <Win x={35} y={-94} w={18} />
          <Win x={-30} y={-42} w={22} h={22} />
          <Door x={18} h={40} color="#4a6a4f" />
        </House>
      </g>
    ),
  },
  {
    slug: 'aurora-rescue', place: 'Airfield', game: 'Aurora Rescue', w: 150, h: 128,
    art: (
      <g>
        <path d="M-64 0V-44A64 60 0 0 1 64-44V0Z" fill="#8a9bb8" />
        <path d="M-65-44A65 61 0 0 1 65-44" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
        <path d="M-46 0V-40A46 42 0 0 1 46-40V0Z" fill="#2a3358" />
        <path d="M-34-18Q-30-34 0-34Q28-34 36-22Q30-10 0-10Q-26-10-34-18Z" fill="#e8504f" />
        <path d="M-32-20L-42-40H-30L-20-30Z" fill="#c23c40" /><path d="M-12-20H18L6-10H-8Z" fill="#ffd166" />
        <circle cx="16" cy="-30" r="8" fill="#bfe9f7" /><path d="M38-36V-8" stroke="#f4ecea" strokeWidth="4" strokeLinecap="round" />
        <circle cx="-14" cy="-5" r="5" fill="#15182f" /><circle cx="14" cy="-5" r="5" fill="#15182f" />
      </g>
    ),
  },
  {
    slug: 'santas-workshop', place: 'Workshop', game: 'Santa’s Workshop', w: 200, h: 164, smoke: [52, -156],
    art: (
      <g>
        <Chimney x={52} y={-150} />
        <House w={174} h={88} roof={58} wall="#a65a45" roofColor="#3f6f5d">
          <path d="M-87-66H87M-87-44H87M-87-22H87" stroke="#8a4738" strokeWidth="2" />
          <circle cy="-108" r="15" fill="#ffd166" /><circle cy="-108" r="20" fill="none" stroke="#ffd166" strokeWidth="7" strokeDasharray="8 7.7" /><circle cy="-108" r="6" fill="#3f6f5d" />
          <Win x={-60} y={-64} w={28} h={28} />
          <Win x={60} y={-64} w={28} h={28} />
          <Door w={48} h={58} color="#c9423f" />
          <path d="M0-60V0" stroke="#2c2340" strokeWidth="2" />
          <Lights from={[-86, -84]} to={[86, -84]} count={11} sag={4} />
        </House>
      </g>
    ),
  },
  {
    slug: 'wrap-it-right', place: 'Gift Shop', game: 'Wrap It Right', w: 164, h: 142,
    art: (
      <g>
        <House w={128} h={82} roof={46} wall="#f0c9a4" roofColor="#b8434b">
          <rect x="-54" y="-50" width="62" height="38" rx="2" fill="#ffd27a" stroke="#2c2340" strokeWidth="2.5" />
          <Gift x={-38} y={-13} s={18} color="#5b8def" ribbon="#fff" />
          <Gift x={-14} y={-13} s={22} color="#3f9d78" ribbon="#ffd166" />
          <path d="M-62-70H62V-56H-62Z" fill="#fff" />
          {[-62, -31, 0, 31].map(x => <rect key={x} x={x} y="-70" width="15.5" height="14" fill="#d94b52" />)}
          <Door x={34} h={44} color="#3f6f5d" />
        </House>
        <Gift x={76} y={2} s={24} color="#d94b52" ribbon="#ffd166" />
      </g>
    ),
  },
  {
    slug: 'snowball-toss', place: 'Snow Field', game: 'Snowball Toss', w: 104, h: 118,
    art: (
      <g>
        <circle cy="-24" r="28" fill="#fff" /><circle cy="-63" r="20" fill="#fff" /><circle cy="-90" r="14" fill="#fff" />
        <path d="M14-46A28 28 0 0 1 4 4A34 34 0 0 0 14-46Z" fill="#c9d8ef" />
        <path d="M-15-101H15M-9-101V-117H9V-101" fill="#2c2340" stroke="#2c2340" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="-5" cy="-93" r="2" fill="#2c2340" /><circle cx="5" cy="-93" r="2" fill="#2c2340" /><path d="M0-89L15-86L0-84Z" fill="#f08a3c" />
        <path d="M-14-79Q0-71 14-79M9-77L16-58" fill="none" stroke="#d94b52" strokeWidth="7" strokeLinecap="round" />
        <path d="M-18-66L-40-82M18-66L38-76" stroke="#5b3d3a" strokeWidth="4" strokeLinecap="round" />
        <circle cx="-38" cy="-4" r="8" fill="#fff" /><circle cx="-28" cy="-2" r="7" fill="#e4edfa" /><circle cx="-34" cy="-14" r="7" fill="#fff" />
      </g>
    ),
  },
  {
    slug: 'reindeer-rally', place: 'Stables', game: 'Reindeer Rally', w: 160, h: 142,
    art: (
      <g>
        <path d="M-64 0V-70L-46-108L0-128L46-108L64-70V0Z" fill="#b8434b" />
        <path d="M-70-70L-49-110L0-131L49-110L70-70" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-34 0V-60H34V0Z" fill="#33243c" stroke="#f4ecea" strokeWidth="4" />
        <path d="M-64-2V-26H-34M34-26H64V-2" fill="none" stroke="#f4ecea" strokeWidth="4" />
        <path d="M-11-48Q-26-58-22-76M-20-62L-30-66M11-48Q26-58 22-76M20-62L30-66" fill="none" stroke="#e7c39a" strokeWidth="4" strokeLinecap="round" />
        <path d="M-14-46Q0-58 14-46Q14-20 0-12Q-14-20-14-46Z" fill="#a8714b" /><circle cx="-6" cy="-38" r="2.2" fill="#1f1830" /><circle cx="6" cy="-38" r="2.2" fill="#1f1830" /><circle cy="-20" r="5" fill="#ff5a5a" />
        <Win x={0} y={-104} w={22} h={22} />
      </g>
    ),
  },
  {
    slug: 'ice-rink-showdown', place: 'Ice Rink', game: 'Ice Rink Showdown', w: 280, h: 112,
    art: (
      <g>
        <ellipse cy="-46" rx="134" ry="47" fill="#fff" /><ellipse cy="-49" rx="122" ry="39" fill="#8fcbe8" />
        <path d="M-60-24L10-80M-20-14L60-74M44-20L92-58" stroke="#d9f1fc" strokeWidth="3" strokeLinecap="round" />
        <path d="M0-88V-10" stroke="#e8504f" strokeWidth="3" /><ellipse cy="-49" rx="24" ry="9" fill="none" stroke="#e8504f" strokeWidth="3" />
        <path d="M-116-38V-60H-98V-32M116-38V-60H98V-32" fill="none" stroke="#c9423f" strokeWidth="5" strokeLinejoin="round" />
        <ellipse cx="4" cy="-36" rx="6" ry="3" fill="#15182f" />
      </g>
    ),
  },
]

type Layout = {
  w: number
  h: number
  /** Size of the signs, so they stay readable when the town is drawn small. */
  sign: number
  /** How far across the moon sits, clear of the heading and buttons. */
  moon: number
  spots: Record<string, [x: number, y: number]>
  pines: Array<[x: number, y: number, size: number]>
  lamps: Array<[x: number, y: number]>
}
type LayoutName = 'wide' | 'medium' | 'phone'

const LAYOUTS: Record<LayoutName, Layout> = {
  wide: {
    w: 1280, h: 740, sign: 1, moon: 1010,
    spots: {
      'find-santa': [92, 408], 'frosted-blueprint': [232, 420], 'title-detective': [394, 432], 'decorate-tree': [640, 478],
      'north-pole-pinball': [892, 432], 'missing-gift': [1046, 420], 'aurora-rescue': [1190, 408], 'santas-workshop': [110, 620],
      'wrap-it-right': [290, 612], 'snowball-toss': [408, 606], 'reindeer-rally': [890, 612], 'ice-rink-showdown': [1118, 620],
    },
    // the ones beyond 0 and 1280 fill the sides of big screens
    pines: [[-60, 398, .85], [-150, 392, .7], [-265, 398, .9], [-400, 394, .75], [-110, 560, 1.05], [-230, 690, 1.2], [-380, 590, 1], [1345, 396, .75], [1450, 400, .9], [1570, 394, .7], [1680, 398, .85], [1370, 570, 1.05], [1500, 694, 1.2], [1650, 600, 1], [20, 400, .8], [160, 392, .7], [300, 396, .7], [476, 408, .9], [520, 412, .65], [775, 410, .8], [968, 398, .7], [1118, 396, .7], [1262, 402, .9], [22, 700, 1], [232, 700, .8], [402, 712, .95], [1000, 716, .95], [1244, 712, 1.05]],
    lamps: [[548, 502], [734, 502]],
  },
  medium: {
    w: 960, h: 700, sign: 1, moon: 690,
    spots: {
      'find-santa': [60, 420], 'frosted-blueprint': [188, 432], 'title-detective': [338, 436], 'decorate-tree': [478, 440],
      'north-pole-pinball': [616, 436], 'missing-gift': [752, 432], 'aurora-rescue': [884, 420], 'santas-workshop': [108, 640],
      'wrap-it-right': [290, 634], 'snowball-toss': [436, 630], 'reindeer-rally': [576, 634], 'ice-rink-showdown': [812, 640],
    },
    pines: [[122, 398, .7], [262, 402, .7], [420, 404, .75], [540, 402, .7], [688, 400, .7], [818, 398, .7], [205, 694, .6], [500, 696, .7], [666, 694, .65]],
    lamps: [],
  },
  phone: {
    w: 640, h: 1165, sign: 1.35, moon: 550,
    spots: {
      'find-santa': [100, 455], 'decorate-tree': [320, 462], 'aurora-rescue': [535, 455], 'frosted-blueprint': [108, 680],
      'title-detective': [320, 684], 'missing-gift': [534, 680], 'santas-workshop': [112, 900], 'wrap-it-right': [320, 900],
      'north-pole-pinball': [535, 900], 'snowball-toss': [90, 1112], 'reindeer-rally': [262, 1112], 'ice-rink-showdown': [490, 1112],
    },
    pines: [[24, 404, .8], [180, 400, .75], [226, 410, .6], [412, 406, .7], [620, 402, .7], [214, 640, .8], [428, 634, .8], [216, 858, .7], [430, 860, .8], [20, 1040, .8], [622, 1010, .8]],
    lamps: [[210, 478], [430, 478]],
  },
}

const layoutFor = (width: number): LayoutName => (width >= 896 ? 'wide' : width >= 620 ? 'medium' : 'phone')

function Sign({ text, className, x, layout }: { text: string; className: string; x: number; layout: Layout }) {
  const width = text.length * 8.7 + 28
  // long names near the edge slide inwards instead of being cut off
  const half = (width / 2) * layout.sign + 3
  const shift = Math.max(half - x, Math.min(0, layout.w - half - x))
  return (
    <g className={className} transform={`translate(${shift} 0) scale(${layout.sign})`}>
      <rect x={-width / 2} y="8" width={width} height="27" rx="7" />
      <text y="27" textAnchor="middle">{text}</text>
    </g>
  )
}

/** One layer of scenery, continued in mirror image on both sides for pages wider than the town.
 *  Layer by layer, with a hair of overlap, so no joint shows. */
function Panorama({ id, children }: { id: string; children: ReactNode }) {
  return (
    <>
      <g id={id}>{children}</g>
      <use href={`#${id}`} transform="translate(1.5 0) scale(-1 1)" />
      <use href={`#${id}`} transform={`translate(${SCENE_W * 2 - 1.5} 0) scale(-1 1)`} />
    </>
  )
}

function Town({ layout }: { layout: Layout }) {
  const left = (layout.w - SCENE_W) / 2
  return (
    <svg className="village-scene" viewBox={`0 0 ${layout.w} ${layout.h}`} role="group" aria-label="Village map. Every building opens a game.">
      <defs>
        <linearGradient id="village-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17244f" /><stop offset=".55" stopColor="#40568f" /><stop offset=".82" stopColor="#b98aa0" /><stop offset="1" stopColor="#f3b58d" />
        </linearGradient>
        <linearGradient id="village-snow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c6d5ee" /><stop offset="1" stopColor="#f2f7ff" />
        </linearGradient>
      </defs>
      <g aria-hidden="true">
        <g transform={`translate(${left} 0)`}>
          <rect x={-SCENE_W} width={SCENE_W * 3} height="420" fill="url(#village-sky)" />
          <rect x={-SCENE_W} y="738" width={SCENE_W * 3} height={Math.max(2, layout.h - 738)} fill="#f2f7ff" />
          <Panorama id="village-layer-stars">
            {/* scattered by a fixed rule, so the sky never changes between renders */}
            {Array.from({ length: 46 }, (_, i) => (
              <circle key={i} className={i % 5 === 0 ? 'village-star' : undefined} cx={(i * 211 + 37) % SCENE_W} cy={(i * 73 + 19) % 235} r={i % 4 === 0 ? 1.9 : 1.1} fill="#fff" opacity=".8" />
            ))}
          </Panorama>
          <Panorama id="village-layer-mountains"><path d="M0 330L110 236L190 300L300 214L430 326L560 262L690 336L820 250L930 320L1060 228L1170 306L1280 240V430H0Z" fill="#65719f" /></Panorama>
          <Panorama id="village-layer-peaks"><path d="M110 236L138 260L118 268L98 256L84 258ZM300 214L336 245L308 256L288 240L266 241ZM560 262L590 279L560 288L532 276ZM820 250L848 269L822 280L792 268ZM1060 228L1092 252L1064 262L1032 248Z" fill="#eaf1fd" /></Panorama>
          <Panorama id="village-layer-hills"><path d="M0 372Q170 318 380 356T760 350T1280 352V740H0Z" fill="#a9bbdc" /></Panorama>
          <Panorama id="village-layer-snow"><path d="M0 404Q220 374 470 402T900 396T1280 392V740H0Z" fill="url(#village-snow)" /></Panorama>
          {layout.w > 640 && <path d="M560 740Q600 610 440 560T170 470L200 462Q330 500 520 520Q640 500 770 520Q960 500 1090 458L1120 466Q1010 540 850 560T730 740Z" fill="#b7c8e6" />}
        </g>
        <g transform={`translate(${layout.moon - 1010} 0)`}>
          <circle cx="1010" cy="112" r="60" fill="#fff3cf" opacity=".13" /><circle cx="1010" cy="112" r="38" fill="#fff3cf" />
          <circle cx="998" cy="102" r="7" fill="#eadcb2" /><circle cx="1021" cy="123" r="5" fill="#eadcb2" />
        </g>
        {layout.pines.map(([x, y, size]) => <Pine key={`${x}-${y}`} x={x} y={y} s={size} />)}
        {layout.lamps.map(([x, y]) => <Lamp key={x} x={x} y={y} />)}
      </g>
      {PLACES.map(({ slug, place, game, w, h, art }) => {
        const [x, y] = layout.spots[slug]
        return (
        <Link key={slug} to={slug} className="village-place" aria-label={`${place}: play ${game}`}>
          <g transform={`translate(${x} ${y})`}>
            <rect x={-w / 2} y={-h} width={w} height={h + 36} fill="transparent" />
            <ellipse rx={w / 2 - 6} ry="7" fill="#7f94bd" opacity=".4" />
            <g className="village-art" aria-hidden="true">{art}</g>
            <Sign className="village-sign" text={place} x={x} layout={layout} />
            <Sign className="village-sign village-sign-game" text={game} x={x} layout={layout} />
          </g>
        </Link>
        )
      })}
    </svg>
  )
}

function Sleigh() {
  return (
    <div className="village-sleigh" aria-hidden="true">
    <svg viewBox="0 0 190 60" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M52 34Q90 20 158 26" stroke="#e8c27a" strokeWidth="1.5" />
      <path d="M6 50H50Q60 50 58 42" stroke="#ffd166" strokeWidth="3" />
      <path d="M8 22Q8 42 22 42H46Q54 40 54 30H34Q24 32 20 22Z" fill="#c9423f" />
      <path d="M8 26Q2 10 18 12Q30 14 26 30Z" fill="#8a5a3c" />
      <circle cx="37" cy="15" r="5" fill="#f0c9a4" /><path d="M30 30Q30 19 38 20Q45 21 45 30Z" fill="#e8504f" /><path d="M32 12Q38 2 44 13Z" fill="#e8504f" /><path d="M31 13H43" stroke="#fff" strokeWidth="3" />
      {[84, 134].map(x => (
        <g key={x} transform={`translate(${x} 0)`} stroke="#3b2a35">
          <path d="M2 28Q12 24 24 27L30 15L38 17L32 23L27 34Q14 38 4 34Z" fill="#a8714b" stroke="none" />
          <path d="M6 33L-4 44M10 34L4 46M22 34L32 42M25 32L38 37" stroke="#a8714b" strokeWidth="3" />
          <path d="M31 15L27 5M29 10L23 8M33 15L36 5" stroke="#e7c39a" strokeWidth="2" />
        </g>
      ))}
    </svg>
    </div>
  )
}

const SKATERS = [
  { coat: '#27304f', hat: '#3f9d78', skin: '#a8714b' },
  { coat: '#7a2f35', hat: '#ffd166', skin: '#f0c9a4' },
]

/** The moving things that belong to a building: each on its own layer above the drawing. */
function TownLife({ layout }: { layout: Layout }) {
  const at = (slug: string, dx: number, dy: number, width: number): CSSProperties => {
    const [x, y] = layout.spots[slug]
    return { left: pct(x + dx, layout.w), top: pct(y + dy, layout.h), width: pct(width, layout.w) }
  }
  return (
    <div className="village-life" aria-hidden="true">
      <i className="village-beam" style={at('find-santa', 0, -161, 190)} />
      <i className="village-glow" style={at('decorate-tree', 0, -150, 90)} />
      {PLACES.map(({ slug, smoke }) => smoke && (
        <span key={slug} className="village-smoke" style={at(slug, smoke[0], smoke[1], 18)}><i /><i /><i /></span>
      ))}
      {SKATERS.map(({ coat, hat, skin }, i) => (
        <svg key={coat} className="village-skater" style={at('ice-rink-showdown', -20, i ? -92 : -112, 40)} viewBox="-20 -56 40 60" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-6 0L0-22L-14 0M0-22V-36" stroke={coat} strokeWidth="6" /><path d="M0-34L10-22L14-2L20-2" stroke="#6b3f3a" strokeWidth="3" />
          <circle cy="-45" r="7.5" fill={skin} /><path d="M-8-47Q0-62 8-47Z" fill={hat} />
        </svg>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- countdown

function Countdown() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  // The season has just ended with this page still open.
  if (now.getMonth() === 0) return <div className="village-countdown"><p>Happy New Year!</p></div>
  const { label, at } = nextCelebration(now)
  const seconds = Math.max(0, Math.ceil((at.getTime() - now.getTime()) / 1000))
  const parts: Array<[number, string]> = [
    [Math.floor(seconds / 86_400), 'days'],
    [Math.floor(seconds / 3600) % 24, 'hrs'],
    [Math.floor(seconds / 60) % 60, 'min'],
    [seconds % 60, 'sec'],
  ]
  return (
    <div className="village-countdown" role="timer" aria-live="off" aria-label={`Countdown to ${label}`}>
      <p>{now.getMonth() === 11 && now.getDate() === 25 ? 'Merry Christmas! New Year in' : `${label} in`}</p>
      <div>
        {parts.map(([value, unit]) => (
          <span key={unit}><b>{String(value).padStart(2, '0')}</b> <small>{unit}</small></span>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- notice board

const MEDALS = ['#f59e0b', '#8391a7', '#b45309']

type BoardProps = { boards: string[]; standing: (board: string) => Standing | null }

/** Top 3 on the village square, one game at a time. */
function NoticeBoard({ boards, standing }: BoardProps) {
  const [picked, setPicked] = useState<string | null>(null)
  const loaded = boards.filter((board) => standing(board))
  if (!loaded.length) return null
  // Open on a game that already has players, so the board is not empty when others are not.
  const board = picked && loaded.includes(picked) ? picked : loaded.find((id) => standing(id)?.top.length) ?? loaded[0]
  const { top, me } = standing(board)!
  const game = HOLIDAY_GAMES.find((item) => item.bestId === board)
  const turn = (step: number) => setPicked(loaded[(loaded.indexOf(board) + step + loaded.length) % loaded.length])

  return (
    <section className="village-board" aria-label="Top 3 on this device">
      <h2><Crown size={14} aria-hidden="true" /> Top 3 on this device</h2>
      <div className="village-board-game">
        <button type="button" onClick={() => turn(-1)} aria-label="Previous game"><ChevronLeft size={16} /></button>
        <span aria-live="polite">{game?.title}</span>
        <button type="button" onClick={() => turn(1)} aria-label="Next game"><ChevronRight size={16} /></button>
      </div>
      {top.length ? (
        <ol>
          {top.map((row) => (
            <li key={row.rank} data-me={row.isMe || undefined}>
              <Medal size={14} color={MEDALS[row.rank - 1]} aria-label={`Rank ${row.rank}`} />
              <span>{row.isMe ? `${row.name} (you)` : row.name}</span>
              <b>{formatBoardScore(board, row.score)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p>No scores yet. Take the #1 spot!</p>
      )}
      {me && !top.some((row) => row.isMe) && <p>You are #{me.rank} with {formatBoardScore(board, me.best)}</p>}
    </section>
  )
}

// ---------------------------------------------------------------- village

export default function HolidayVillage({ boards, standing }: BoardProps) {
  const root = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(true)
  const [name, setName] = useState<LayoutName>('wide')
  const layout = LAYOUTS[name]

  // Measured before the first paint, then again whenever the page or the side menu changes size.
  // The height is the visible work area, whatever the page around it takes.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const scroller = el.closest('main')
    const measure = () => {
      setName(layoutFor(el.clientWidth))
      if (scroller) el.style.setProperty('--village-h', `${Math.max(480, scroller.clientHeight - 48)}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (scroller) observer.observe(scroller)
    return () => observer.disconnect()
  }, [])

  // Nothing moves while the village is scrolled out of view.
  useEffect(() => {
    if (!root.current) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])

  return (
    <section ref={root} className="village" data-layout={name} data-still={!visible || undefined} aria-labelledby="village-title">
      <div className="village-frame">
        <div className="village-top">
          <Countdown />
          <nav aria-label="Holiday Corner">
            <button type="button" onClick={() => document.getElementById('holiday-games')?.scrollIntoView({ behavior: 'smooth' })}>
              <LayoutGrid size={15} aria-hidden="true" /> All games
            </button>
          </nav>
          <div className="village-hero">
            <h1 id="village-title">Jingle Town</h1>
            <p>Every door opens a game.</p>
            <Link to={HERO_GAME.slug} className="village-play" aria-label={`Play ${HERO_GAME.title}`}>
              <Play size={22} fill="currentColor" aria-hidden="true" />
              <span><small>Play now</small>{HERO_GAME.title}</span>
            </Link>
          </div>
        </div>
        <Sleigh />
        <div className="village-town">
          <div className="village-map">
            <Town layout={layout} />
            <TownLife layout={layout} />
          </div>
          <NoticeBoard boards={boards} standing={standing} />
        </div>
        <div className="village-snowfall" aria-hidden="true"><i /><i /><i /></div>
      </div>
    </section>
  )
}
