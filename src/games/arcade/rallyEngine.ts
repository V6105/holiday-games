export const RALLY_W = 600
export const RALLY_H = 440
const SAMPLES = 180
export type RoadPoint = { x: number; y: number; nx: number; ny: number }
type Feature = { at: number; lane: number; kind: 'boost' | 'snow' }
export type Track = {
  id: string; name: string; points: RoadPoint[]; features: Feature[]; ice: [number, number][];
  sky: [string, string, string]; iceColor: string;
}
type Anchor = [number, number]

function road(anchors: Anchor[]): RoadPoint[] {
  const raw: Anchor[] = []
  const n = anchors.length
  for (let i = 0; i < n; i += 1) {
    const [a, b, c, d] = [anchors[(i + n - 1) % n], anchors[i], anchors[(i + 1) % n], anchors[(i + 2) % n]]
    const coordinate = (axis: 0 | 1, t: number) =>
      0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t +
        (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t ** 2 +
        (-a[axis] + 3 * b[axis] - 3 * c[axis] + d[axis]) * t ** 3)
    for (let s = 0; s < 30; s += 1) raw.push([coordinate(0, s / 30), coordinate(1, s / 30)])
  }
  raw.push(raw[0])
  const edges = raw.slice(1).map((point, i) => Math.hypot(point[0] - raw[i][0], point[1] - raw[i][1]))
  const total = edges.reduce((sum, length) => sum + length, 0)
  let edge = 0
  let offset = 0
  const uniform = Array.from({ length: SAMPLES }, (_, index) => {
    const target = total * index / SAMPLES
    while (edge < edges.length - 1 && offset + edges[edge] < target) {
      offset += edges[edge]
      edge += 1
    }
    const fraction = (target - offset) / edges[edge]
    return raw[edge].map((value, axis) => value + (raw[edge + 1][axis] - value) * fraction)
  })
  return uniform.map(([x, y], index) => {
    const previous = uniform[(index + SAMPLES - 1) % SAMPLES]
    const next = uniform[(index + 1) % SAMPLES]
    const dx = next[0] - previous[0]
    const dy = next[1] - previous[1]
    const length = Math.hypot(dx, dy)
    return { x, y, nx: -dy / length, ny: dx / length }
  })
}

export const TRACKS: Track[] = [
  {
    id: 'aurora', name: 'Aurora Loop',
    sky: ['#17344e', '#0d3949', '#081f35'], iceColor: '#487e96',
    points: road([[160, 341], [353, 359], [498, 300], [490, 185], [407, 84], [247, 109], [119, 93], [94, 221]]),
    ice: [[.21, .32], [.61, .72]],
    features: [
      { at: .12, lane: -23, kind: 'boost' }, { at: .30, lane: 0, kind: 'snow' },
      { at: .47, lane: 22, kind: 'boost' }, { at: .64, lane: -24, kind: 'snow' },
      { at: .79, lane: 0, kind: 'snow' }, { at: .91, lane: 23, kind: 'boost' },
    ],
  },
  {
    id: 'ridge', name: 'Glacier Ridge',
    sky: ['#1b3158', '#263f71', '#12253e'], iceColor: '#577da7',
    points: road([[176, 346], [359, 361], [505, 284], [461, 152], [392, 90], [322, 154], [205, 80], [95, 151], [102, 285]]),
    ice: [[.12, .24], [.40, .55], [.68, .80]],
    features: [
      { at: .10, lane: 0, kind: 'snow' }, { at: .24, lane: 23, kind: 'boost' },
      { at: .39, lane: -22, kind: 'snow' }, { at: .49, lane: 0, kind: 'boost' },
      { at: .66, lane: 0, kind: 'snow' }, { at: .76, lane: 23, kind: 'snow' }, { at: .90, lane: -22, kind: 'boost' },
    ],
  },
  {
    id: 'candy-coast', name: 'Candy Cane Coast',
    sky: ['#41294a', '#693b57', '#272038'], iceColor: '#795d88',
    points: road([[133, 332], [280, 354], [464, 331], [510, 228], [455, 123], [301, 86], [168, 104], [87, 200]]),
    ice: [[.34, .43], [.73, .82]],
    features: [
      { at: .13, lane: 0, kind: 'boost' }, { at: .28, lane: -21, kind: 'snow' },
      { at: .43, lane: 22, kind: 'boost' }, { at: .60, lane: 0, kind: 'snow' },
      { at: .78, lane: -23, kind: 'boost' }, { at: .91, lane: 21, kind: 'snow' },
    ],
  },
  {
    id: 'pinewood', name: 'Pinewood Pass',
    sky: ['#1e3b46', '#1e5146', '#122b39'], iceColor: '#467c7e',
    points: road([[166, 337], [308, 291], [456, 347], [513, 254], [479, 138], [350, 105], [234, 145], [126, 98], [84, 207]]),
    ice: [[.13, .25], [.42, .52], [.72, .81]],
    features: [
      { at: .08, lane: 22, kind: 'boost' }, { at: .21, lane: 0, kind: 'snow' },
      { at: .36, lane: -23, kind: 'boost' }, { at: .47, lane: 23, kind: 'snow' },
      { at: .58, lane: 0, kind: 'snow' }, { at: .70, lane: -21, kind: 'snow' },
      { at: .84, lane: 21, kind: 'boost' },
    ],
  },
  {
    id: 'tinsel-town', name: 'Tinsel Town',
    sky: ['#3e374b', '#57523f', '#282337'], iceColor: '#786f85',
    points: road([[210, 353], [448, 350], [512, 280], [502, 151], [423, 85], [278, 89], [185, 120], [96, 170], [85, 284]]),
    ice: [[.21, .32], [.55, .65], [.83, .91]],
    features: [
      { at: .10, lane: -23, kind: 'boost' }, { at: .23, lane: 0, kind: 'snow' },
      { at: .35, lane: 22, kind: 'boost' }, { at: .48, lane: 23, kind: 'snow' },
      { at: .62, lane: -22, kind: 'boost' }, { at: .76, lane: 0, kind: 'snow' },
      { at: .89, lane: -22, kind: 'snow' }, { at: .96, lane: 21, kind: 'boost' },
    ],
  },
  {
    id: 'blizzard-basin', name: 'Blizzard Basin',
    sky: ['#242f50', '#345677', '#152743'], iceColor: '#6285a7',
    points: road([[149, 350], [341, 339], [486, 326], [521, 221], [471, 96], [385, 105], [309, 186], [204, 106], [101, 144], [79, 250]]),
    ice: [[.12, .25], [.32, .48], [.62, .76], [.86, .94]],
    features: [
      { at: .09, lane: 23, kind: 'boost' }, { at: .17, lane: -21, kind: 'snow' },
      { at: .29, lane: 0, kind: 'snow' }, { at: .42, lane: 24, kind: 'boost' },
      { at: .54, lane: 0, kind: 'snow' }, { at: .67, lane: -22, kind: 'boost' },
      { at: .79, lane: 22, kind: 'snow' }, { at: .90, lane: -22, kind: 'snow' },
    ],
  },
  {
    id: 'midnight-summit', name: 'Midnight Summit',
    sky: ['#29234f', '#443a70', '#171f41'], iceColor: '#645e9a',
    points: road([[174, 355], [323, 321], [448, 355], [518, 270], [488, 174], [428, 102], [340, 168], [247, 91], [130, 122], [84, 252]]),
    ice: [[.10, .22], [.30, .41], [.49, .65], [.73, .85]],
    features: [
      { at: .08, lane: -23, kind: 'boost' }, { at: .19, lane: 0, kind: 'snow' },
      { at: .28, lane: 22, kind: 'boost' }, { at: .37, lane: -21, kind: 'snow' },
      { at: .51, lane: 0, kind: 'snow' }, { at: .62, lane: 22, kind: 'boost' },
      { at: .73, lane: 22, kind: 'snow' }, { at: .82, lane: -22, kind: 'snow' },
      { at: .93, lane: -23, kind: 'boost' },
    ],
  },
]

export function roadAt(track: Track, progress: number, lane = 0) {
  const position = Math.max(0, Math.min(1, progress)) * SAMPLES
  const index = Math.floor(position)
  const a = track.points[index % SAMPLES]
  const b = track.points[(index + 1) % SAMPLES]
  const t = position - index
  const nx = a.nx + (b.nx - a.nx) * t
  const ny = a.ny + (b.ny - a.ny) * t
  return { x: a.x + (b.x - a.x) * t + nx * lane, y: a.y + (b.y - a.y) * t + ny * lane, nx, ny }
}

export type GhostSample = [time: number, progress: number, lane: number]
export type RallyGhost = { time: number; samples: GhostSample[] }
export type RallyState = ReturnType<typeof newRally>

export function newRally() {
  return {
    time: 0, progress: 0, laps: 0, lane: 0, lateral: 0, speed: 0, boosts: 0, boostTimer: 0, snowTimer: 0,
    ice: false, event: '', eventTimer: 0, samples: [[0, 0, 0]] as GhostSample[],
  }
}

export function drive(track: Track, race: RallyState, dt: number, steering: number, brake: boolean, loop = false, pace = 1) {
  if (race.progress >= 1) return
  const seconds = dt / 1000
  const previous = race.progress
  race.time += dt
  race.ice = track.ice.some(([from, to]) => previous >= from && previous <= to)
  race.boostTimer = Math.max(0, race.boostTimer - dt)
  race.snowTimer = Math.max(0, race.snowTimer - dt)
  race.eventTimer = Math.max(0, race.eventTimer - dt)
  const target = brake ? .039 : race.snowTimer ? .043 : race.boostTimer ? .132 : .091
  race.speed += (target * pace - race.speed) * Math.min(1, seconds * (brake || race.snowTimer ? 7 : 3))
  const here = roadAt(track, previous)
  const ahead = roadAt(track, loop ? (previous + .016) % 1 : Math.min(1, previous + .016))
  const corner = here.nx * ahead.ny - here.ny * ahead.nx
  race.lateral += (steering * (race.ice ? 360 : 510) - corner * race.speed * (race.ice ? 1600 : 400)) * seconds
  race.lateral *= Math.exp(-(race.ice ? 3.7 : 7.5) * seconds)
  race.lane += race.lateral * seconds
  if (Math.abs(race.lane) > 34) {
    race.lane = Math.sign(race.lane) * 34
    race.lateral *= -0.24
    if (!race.boostTimer) race.speed *= Math.exp(-.65 * seconds)
  }
  const distance = previous + race.speed * seconds
  if (loop && distance >= 1) race.laps += 1
  race.progress = loop ? distance % 1 : Math.min(1, distance)
  for (const feature of track.features) {
    const position = loop && feature.at <= previous ? feature.at + 1 : feature.at
    if (position <= previous || position > distance || Math.abs(race.lane - feature.lane) > 15) continue
    race.eventTimer = 1400
    if (feature.kind === 'boost') {
      race.boostTimer = 1450
      race.snowTimer = 0
      race.boosts += 1
      race.event = 'Boost!'
    } else {
      race.snowTimer = 1200
      race.boostTimer = 0
      race.event = 'Snowbank!'
    }
  }
  if (!loop && (race.time - race.samples[race.samples.length - 1][0] >= 90 || race.progress === 1)) {
    race.samples.push([race.time, race.progress, race.lane])
  }
}

export const ENDURANCE_MINUTES = [5, 10, 15] as const
export type EnduranceMinutes = (typeof ENDURANCE_MINUTES)[number]

const BOT_DRIVERS = [
  { name: 'Holly', color: '#8cf4b4', lane: -21, pace: .94, boosts: false },
  { name: 'Comet', color: '#82ddff', lane: 21, pace: .98, boosts: true },
  { name: 'Frost', color: '#d8baff', lane: -7, pace: 1.01, boosts: true },
]

export function newEndurance(player: RallyState, minutes: EnduranceMinutes) {
  player.lane = 8
  return {
    time: 0,
    duration: minutes * 60_000,
    minutes,
    bots: BOT_DRIVERS.map(driver => ({ ...driver, race: { ...newRally(), lane: driver.lane } })),
  }
}

export type Endurance = ReturnType<typeof newEndurance>

export function advanceEndurance(
  track: Track, player: RallyState, race: Endurance, elapsed: number, dt: number, steering: number, brake: boolean,
) {
  const remaining = race.duration - race.time
  if (remaining <= 0) return
  race.time += Math.min(elapsed, remaining)
  const frame = Math.min(dt, remaining)
  drive(track, player, frame, steering, brake, true)
  for (const bot of race.bots) {
    const driver = bot.race
    const upcoming = track.features.find(feature => {
      const gap = (feature.at - driver.progress + 1) % 1
      return gap > 0 && gap < .095
    })
    let target = bot.lane
    if (upcoming?.kind === 'snow' && Math.abs(upcoming.lane - target) < 17) target = upcoming.lane > 0 ? -17 : 17
    if (upcoming?.kind === 'boost' && bot.boosts && (driver.laps + (bot.lane < 0 ? 1 : 0)) % 3 !== 0) target = upcoming.lane
    const correction = (target - driver.lane) * .14 - driver.lateral * .025
    drive(track, driver, frame, Math.max(-1, Math.min(1, correction)), false, true, bot.pace)
  }
}

export function enduranceStandings(player: RallyState, race: Endurance) {
  return [{ name: 'You', color: '#ff8bb0', race: player }, ...race.bots]
    .sort((a, b) => (b.race.laps + b.race.progress) - (a.race.laps + a.race.progress))
    .map(({ name, color, race }) => ({ name, color, laps: race.laps }))
}

export function ghostPosition(ghost: RallyGhost | null, time: number) {
  if (!ghost || time > ghost.time) return null
  const index = ghost.samples.findIndex((sample) => sample[0] >= time)
  if (index < 0) return null
  const a = ghost.samples[Math.max(0, index - 1)]
  const b = ghost.samples[index]
  const blend = b[0] > a[0] ? (time - a[0]) / (b[0] - a[0]) : 0
  return { progress: a[1] + (b[1] - a[1]) * blend, lane: a[2] + (b[2] - a[2]) * blend }
}

export function validGhost(data: unknown): data is RallyGhost {
  if (!data || typeof data !== 'object') return false
  const { time, samples } = data as RallyGhost
  return Number.isFinite(time) && time > 0 && time <= 300_000 && Array.isArray(samples) && samples.length >= 2 &&
    samples.length <= 4000 && samples.every((sample, index) =>
      Array.isArray(sample) && sample.length === 3 && sample.every(Number.isFinite) &&
      sample[0] >= 0 && sample[0] <= time && sample[1] >= 0 && sample[1] <= 1 && Math.abs(sample[2]) <= 34 &&
      (index === 0 || sample[0] > samples[index - 1][0])) && samples[samples.length - 1][1] === 1
}
