export const TABLE_WIDTH = 440
export const TABLE_HEIGHT = 640
export const BALL_RADIUS = 8
export const FLIPPER_LENGTH = 70
export const FLIPPER_RADIUS = 9
export const FLIPPER_REST = 0.27
const FLIPPER_RAISED = -0.56
const MAX_SPEED = 1250
const COMBO_WINDOW = 2600
const PHYSICS_STEP = 4
const LAUNCH_SPEEDS = [1180, 1000, 900] as const

export type Point = { x: number; y: number }
type Segment = readonly [Point, Point]
type Ball = Point & { vx: number; vy: number; bumper: number }
export type FlipperSide = 'left' | 'right'
export type FlipperInput = Record<FlipperSide, boolean>

export const PIVOTS = { left: { x: 126, y: 554 }, right: { x: 306, y: 554 } }
export const TARGETS = [
  { x: 116, y: 193, radius: 31, value: 100, color: '#77f1e2', title: 'Star', glyph: '✦' },
  { x: 216, y: 137, radius: 35, value: 150, color: '#ffcf78', title: 'Bell', glyph: '🔔' },
  { x: 316, y: 193, radius: 31, value: 125, color: '#ff91b2', title: 'Gift', glyph: '🎁' },
] as const
export const ALL_TARGETS = (1 << TARGETS.length) - 1
const LAUNCHER = { x: 406, y: 568 }

function segments(points: readonly (readonly [number, number])[]): Segment[] {
  return points.slice(1).map(([x, y], i) => [{ x: points[i][0], y: points[i][1] }, { x, y }])
}

export const RAILS = [
  ...segments([[27, 518], [18, 444], [18, 144], [30, 94], [62, 54], [110, 30], [166, 22], [279, 22], [327, 30], [372, 55], [404, 98], [422, 147], [422, 609]]),
  ...segments([[390, 169], [390, 452], [365, 497], [306, 543]]),
  ...segments([[29, 451], [58, 496], [126, 543]]),
]
export const SLINGS = [
  ...segments([[66, 443], [118, 492], [96, 496], [66, 443]]),
  ...segments([[365, 443], [314, 492], [337, 496], [365, 443]]),
]

export type PinballTable = {
  phase: 'serve' | 'live' | 'over'
  balls: Ball[]
  ballsLeft: number
  score: number
  targetMask: number
  multiActive: boolean
  multiplier: number
  comboTime: number
  remainderMs: number
  flippers: Record<FlipperSide, number>
  flash: number[]
  sparks: { x: number; y: number; label: string; color: string; ms: number }[]
}

export function newTable(): PinballTable {
  return {
    phase: 'serve',
    balls: [],
    ballsLeft: LAUNCH_SPEEDS.length,
    score: 0,
    targetMask: 0,
    multiActive: false,
    multiplier: 1,
    comboTime: 0,
    remainderMs: 0,
    flippers: { left: FLIPPER_REST, right: FLIPPER_REST },
    flash: TARGETS.map(() => 0),
    sparks: [],
  }
}

export function launchBall(table: PinballTable) {
  if (table.phase !== 'serve') return
  table.phase = 'live'
  table.remainderMs = 0
  table.balls.push({ ...LAUNCHER, vx: 0, vy: -LAUNCH_SPEEDS[LAUNCH_SPEEDS.length - table.ballsLeft], bumper: -1 })
}

export function launcherPosition() {
  return LAUNCHER
}

export function flipperTip(side: FlipperSide, angle: number): Point {
  const pivot = PIVOTS[side]
  return {
    x: pivot.x + (side === 'left' ? 1 : -1) * Math.cos(angle) * FLIPPER_LENGTH,
    y: pivot.y + Math.sin(angle) * FLIPPER_LENGTH,
  }
}

function bounce(ball: Ball, nx: number, ny: number, faceSpeed: number, elasticity: number) {
  const inbound = ball.vx * nx + ball.vy * ny
  if (inbound < faceSpeed) {
    const push = (faceSpeed - inbound) * (1 + elasticity)
    ball.vx += nx * push
    ball.vy += ny * push
  }
}

function collideRail(ball: Ball, [start, end]: Segment, radius: number, elasticity: number, kicker = 0, kickUp = false) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const along = Math.max(0, Math.min(1, ((ball.x - start.x) * dx + (ball.y - start.y) * dy) / (dx * dx + dy * dy)))
  const nearest = { x: start.x + dx * along, y: start.y + dy * along }
  const offsetX = ball.x - nearest.x
  const offsetY = ball.y - nearest.y
  const distance = Math.hypot(offsetX, offsetY)
  if (distance >= radius || distance < 0.001) return false
  const nx = offsetX / distance
  const ny = offsetY / distance
  ball.x = nearest.x + nx * radius
  ball.y = nearest.y + ny * radius
  bounce(ball, nx, ny, kicker * along, elasticity)
  if (kickUp && ny < -0.18) ball.vy = Math.min(ball.vy, -420 - 400 * along)
  return true
}

function hitTarget(table: PinballTable, ball: Ball, index: number) {
  const target = TARGETS[index]
  const dx = ball.x - target.x
  const dy = ball.y - target.y
  const distance = Math.hypot(dx, dy)
  const limit = target.radius + BALL_RADIUS
  if (distance >= limit || distance < 0.001) return false

  const nx = dx / distance
  const ny = dy / distance
  ball.x = target.x + nx * limit
  ball.y = target.y + ny * limit
  if (ball.bumper === index) {
    bounce(ball, nx, ny, 0, 0.68)
    return true
  }

  ball.bumper = index
  const kick = Math.max(360, Math.hypot(ball.vx, ball.vy) * 0.88)
  const impact = ball.vx * nx + ball.vy * ny
  ball.vx = (ball.vx - impact * nx) * 0.45 + nx * kick
  ball.vy = (ball.vy - impact * ny) * 0.45 + ny * kick
  table.multiplier = table.comboTime > 0 ? Math.min(5, table.multiplier + 1) : 1
  table.comboTime = COMBO_WINDOW
  const points = target.value * table.multiplier
  table.score += points
  table.targetMask |= 1 << index
  table.flash[index] = 300
  table.sparks.push({ x: target.x, y: target.y - 35, label: '+' + points, color: target.color, ms: 850 })
  if (table.targetMask === ALL_TARGETS && !table.multiActive) {
    table.multiActive = true
    table.score += 750
    table.balls.push(
      { x: 166, y: 299, vx: -230, vy: -435, bumper: -1 },
      { x: 266, y: 299, vx: 230, vy: -435, bumper: -1 },
    )
    table.sparks.push({ x: TABLE_WIDTH / 2, y: 302, label: 'MULTIBALL +750', color: '#ffdf94', ms: 1550 })
  }
  return true
}

function stepTable(table: PinballTable, duration: number, input: FlipperInput) {
  const seconds = duration / 1000
  table.comboTime = Math.max(0, table.comboTime - duration)
  if (!table.comboTime) table.multiplier = 1
  table.flash = table.flash.map((ms) => Math.max(0, ms - duration))
  table.sparks = table.sparks.filter((spark) => {
    spark.ms -= duration
    spark.y -= duration * 0.035
    return spark.ms > 0
  })

  for (const side of ['left', 'right'] as const) {
    const angle = table.flippers[side]
    const target = input[side] ? FLIPPER_RAISED : FLIPPER_REST
    const amount = Math.min(Math.abs(target - angle), seconds * (input[side] ? 24 : 16))
    table.flippers[side] = angle + Math.sign(target - angle) * amount
  }

  const ballCount = table.balls.length
  for (let i = 0; i < ballCount; i += 1) {
    const ball = table.balls[i]
    ball.vy += 670 * seconds
    const speed = Math.hypot(ball.vx, ball.vy)
    if (speed > MAX_SPEED) {
      ball.vx *= MAX_SPEED / speed
      ball.vy *= MAX_SPEED / speed
    }
    ball.x += ball.vx * seconds
    ball.y += ball.vy * seconds
    for (const rail of RAILS) collideRail(ball, rail, BALL_RADIUS + 2, 0.88)
    for (const sling of SLINGS) collideRail(ball, sling, BALL_RADIUS + 2, 1.05, 45)

    if (ball.bumper >= 0) {
      const target = TARGETS[ball.bumper]
      if (Math.hypot(ball.x - target.x, ball.y - target.y) > target.radius + BALL_RADIUS + 3) ball.bumper = -1
    }
    TARGETS.forEach((_, index) => hitTarget(table, ball, index))

    for (const side of ['left', 'right'] as const) {
      const angle = table.flippers[side]
      const kicking = input[side] && angle > FLIPPER_RAISED + 0.05
      collideRail(ball, [PIVOTS[side], flipperTip(side, angle)], BALL_RADIUS + FLIPPER_RADIUS, 0.56, kicking ? 550 : 0, kicking)
    }

    // The launch lane (between the inner rail at x=390 and the outer wall) has no
    // floor, so a ball that drops back into it would drain without the player ever
    // touching it. Kick it back up the lane instead, like a real auto-plunger.
    if (ball.x > 392 && ball.y >= LAUNCHER.y && ball.vy > 0) {
      ball.x = LAUNCHER.x
      ball.y = LAUNCHER.y
      ball.vx = 0
      ball.vy = -LAUNCH_SPEEDS[1]
      ball.bumper = -1
      table.sparks.push({ x: LAUNCHER.x - 46, y: LAUNCHER.y - 48, label: 'Kickback!', color: '#9fe8ff', ms: 800 })
    }
  }
  table.balls = table.balls.filter((ball) => ball.y < TABLE_HEIGHT + BALL_RADIUS * 2)
  if (!table.balls.length) {
    table.ballsLeft -= 1
    table.phase = table.ballsLeft > 0 ? 'serve' : 'over'
    table.targetMask = 0
    table.multiActive = false
    table.comboTime = 0
    table.multiplier = 1
    table.flippers = { left: FLIPPER_REST, right: FLIPPER_REST }
  }
}

export function advanceTable(table: PinballTable, duration: number, input: FlipperInput) {
  table.remainderMs += duration
  while (table.remainderMs >= PHYSICS_STEP && table.phase === 'live') {
    table.remainderMs -= PHYSICS_STEP
    stepTable(table, PHYSICS_STEP, input)
  }
}
