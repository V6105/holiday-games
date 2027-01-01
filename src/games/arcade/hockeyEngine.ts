export const RINK_W = 500
export const RINK_H = 600
export const MID = RINK_H / 2
export const GOAL_HALF = 82
export const RAIL = 18
export const MALLET = 25
export const PUCK = 10
export const WIN_GOALS = 3
export type Point = { x: number; y: number }
type Body = Point & { vx: number; vy: number }

export const OPPONENTS = [
  { id: 'rookie', name: 'Snow Rookie', speed: 240, reach: 108, wobble: 68 },
  { id: 'pro', name: 'Rink Pro', speed: 365, reach: 145, wobble: 40 },
  { id: 'champion', name: 'Ice Champion', speed: 480, reach: 178, wobble: 16 },
] as const
export type Opponent = typeof OPPONENTS[number]
const center = RINK_W / 2

function body(x: number, y: number, vx = 0, vy = 0): Body { return { x, y, vx, vy } }
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export type HockeyState = ReturnType<typeof newMatch>

export function newMatch() {
  return {
    player: body(center, 483), cpu: body(center, 122), puck: body(center - 32, MID, -55, 285),
    playerGoals: 0, cpuGoals: 0, elapsed: 0, remainder: 0, serve: 550, slow: 0, message: 'Face-off', over: false,
  }
}

function move(mallet: Body, aim: Point, speed: number, seconds: number, top: boolean) {
  const targetX = clamp(aim.x, RAIL + MALLET, RINK_W - RAIL - MALLET)
  const targetY = clamp(aim.y, top ? RAIL + MALLET : MID + MALLET, top ? MID - MALLET : RINK_H - RAIL - MALLET)
  const dx = targetX - mallet.x, dy = targetY - mallet.y
  const scale = Math.min(1, speed * seconds / (Math.hypot(dx, dy) || 1))
  mallet.vx = dx * scale / seconds;mallet.vy = dy * scale / seconds
  mallet.x += dx * scale;mallet.y += dy * scale
}

function strike(puck: Body, mallet: Body) {
  const dx = puck.x - mallet.x
  const dy = puck.y - mallet.y
  const distance = Math.hypot(dx, dy)
  const limit = PUCK + MALLET
  if (distance >= limit) return
  const nx = distance ? dx / distance : 0
  const ny = distance ? dy / distance : mallet.y > MID ? -1 : 1
  puck.x = mallet.x + nx * (limit + .1)
  puck.y = mallet.y + ny * (limit + .1)
  const approach = (mallet.vx - puck.vx) * nx + (mallet.vy - puck.vy) * ny
  if (approach <= 0) return
  const impulse = Math.max(80, approach * 1.9)
  puck.vx += nx * impulse; puck.vy += ny * impulse
}

function pointFor(state: HockeyState, playerWonPoint: boolean) {
  if (playerWonPoint) state.playerGoals += 1
  else state.cpuGoals += 1
  state.over = state.playerGoals === WIN_GOALS || state.cpuGoals === WIN_GOALS
  const points = state.playerGoals + state.cpuGoals
  state.puck = body(center + (points % 2 ? 38 : -32), MID, points % 2 ? 50 : -55, playerWonPoint ? -280 : 285)
  state.player = body(center, 483);state.cpu = body(center, 122)
  state.message = playerWonPoint ? 'Your goal!' : 'Opponent goal'
  state.serve = 760;state.slow = 0
}

function step(state: HockeyState, opponent: Opponent, aim: Point, seconds: number) {
  state.elapsed += seconds
  state.serve = Math.max(0, state.serve - seconds * 1000)
  const puck = state.puck
  move(state.player, aim, 970, seconds, false)
  const attack = puck.y < MID + 7
  const wobble = Math.sin(state.elapsed * 2.1) * opponent.wobble
  const defendX = center + (puck.x - center) * .45
  move(state.cpu, {
    x: (attack ? puck.x : defendX) + wobble,
    y: attack ? Math.min(puck.y - 22, 93 + opponent.reach) : 102,
  }, opponent.speed, seconds, true)
  if (state.serve) return

  const speed = Math.hypot(puck.vx, puck.vy)
  if (speed > 1140) { puck.vx *= 1140 / speed;puck.vy *= 1140 / speed }
  const beforeY = puck.y
  puck.x += puck.vx * seconds;puck.y += puck.vy * seconds
  const friction = Math.exp(-.13 * seconds)
  puck.vx *= friction;puck.vy *= friction
  const left = RAIL + PUCK, right = RINK_W - left
  if (puck.x < left) { puck.x = left;puck.vx = Math.abs(puck.vx) * .93 }
  if (puck.x > right) { puck.x = right;puck.vx = -Math.abs(puck.vx) * .93 }
  const inNet = Math.abs(puck.x - center) < GOAL_HALF - 3
  if (inNet) {
    if (puck.y <= 5) { pointFor(state, true);return }
    if (puck.y >= RINK_H - 5) { pointFor(state, false);return }
  } else if (beforeY < left || beforeY > RINK_H - left) {
    // Already past the end line inside the goal mouth: the posts bounce it back
    // into the mouth instead of snapping it out of the net in one frame.
    puck.x = center + Math.sign(puck.x - center) * (GOAL_HALF - 3.5)
    puck.vx = -puck.vx * .93
  } else {
    if (puck.y < left) { puck.y = left;puck.vy = Math.abs(puck.vy) * .93 }
    if (puck.y > RINK_H - left) { puck.y = RINK_H - left;puck.vy = -Math.abs(puck.vy) * .93 }
  }
  strike(puck, state.player);strike(puck, state.cpu)
  if (speed < 70) {
    state.slow += seconds
    if (state.slow > 1.25) {
      const nearSide = puck.x < left + 12 || puck.x > right - 12
      const nearEnd = puck.y < left + 12 || puck.y > RINK_H - left - 12
      if (nearSide && nearEnd) {
        state.puck = body(center + (puck.x < center ? 30 : -30), MID, puck.x < center ? 95 : -95, puck.y < MID ? 270 : -270)
        state.serve = 550
        state.message = 'Corner face-off'
      } else {
        puck.vx += puck.x < center ? 125 : -125
        puck.vy += puck.y < MID ? 145 : -145
      }
      state.slow = 0
    }
  } else state.slow = 0
}

export function runHockey(state: HockeyState, opponent: Opponent, aim: Point, ms: number) {
  state.remainder += ms
  while (state.remainder >= 4 && !state.over) {
    state.remainder -= 4
    step(state, opponent, aim, .004)
  }
}
