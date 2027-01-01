import CanvasGame, { BOARD_H, BOARD_W, drawPopups, movePopups, type Popup, type Point } from './CanvasGame'
import { UI_FONT, roundRect } from '../shared'

// Candy Tilt: tip the whole board left or right to roll a candy down the shelves and
// into the jar. Past every gap waits an open chute, so rolling too fast loses the candy.

const LEFT = 26
const RIGHT = BOARD_W - 26
const FIRST = 118
const FLOOR = BOARD_H - 34
const R = 12
const MAX_TILT = 0.42 // radians, about 24 degrees
const GRAVITY = 0.0011
const START_MS = 75_000

/** A shelf runs wall to wall except for one gap; the short end beyond the gap opens into a chute. */
type Shelf = { y: number; gapFrom: number; gapTo: number; chute: 'left' | 'right' | null }
type Star = Point & { taken: boolean }
type Game = {
  over: boolean; score: number; time: number; level: number; t: number
  shelves: Shelf[]; stars: Star[]; jar: number; jarW: number
  x: number; y: number; vx: number; vy: number; spin: number
  tilt: number; keys: number; drag: number | null
  /** While above zero the candy is being replaced and the clock waits. */
  wait: number; popups: Popup[]
}

export function makeLevel(level: number): Pick<Game, 'shelves' | 'stars' | 'jar' | 'jarW'> {
  const count = Math.min(5, 2 + Math.ceil(level / 2))
  const spacing = (FLOOR - FIRST) / count
  const gap = Math.max(48, 66 - level * 3)
  const stars: Star[] = []
  const shelves = Array.from({ length: count }, (_, row): Shelf => {
    // gaps switch sides, so the candy always crosses the board before it drops
    const right = row % 2 === level % 2
    const inset = 62 + Math.random() * 60
    const from = right ? RIGHT - inset - gap : LEFT + inset
    const y = FIRST + row * spacing
    stars.push({ x: right ? LEFT + 90 + Math.random() * 150 : RIGHT - 90 - Math.random() * 150, y: y - 20, taken: false })
    return { y, gapFrom: from, gapTo: from + gap, chute: level > 1 ? (right ? 'right' : 'left') : null }
  })
  const jarW = Math.max(54, 84 - level * 4)
  const lastRight = (count - 1) % 2 === level % 2
  const jar = lastRight ? LEFT + 60 + Math.random() * 90 : RIGHT - 60 - jarW - Math.random() * 90
  return { shelves, stars, jar, jarW }
}

function placeCandy(game: Game) {
  // start above the solid end of the first shelf, away from its gap
  game.x = game.shelves[0].gapFrom > BOARD_W / 2 ? LEFT + 60 : RIGHT - 60
  game.y = FIRST - 60
  game.vx = 0
  game.vy = 0
}

function create(): Game {
  const game: Game = {
    over: false, score: 0, time: START_MS, level: 1, t: 0, ...makeLevel(1),
    x: 0, y: 0, vx: 0, vy: 0, spin: 0, tilt: 0, keys: 0, drag: null, wait: 0, popups: [],
  }
  placeCandy(game)
  return game
}

/** Keeps the candy out of a flat bar with square ends. */
function collide(game: Game, x1: number, x2: number, y1: number, y2: number) {
  const px = Math.max(x1, Math.min(x2, game.x))
  const py = Math.max(y1, Math.min(y2, game.y))
  const dx = game.x - px
  const dy = game.y - py
  const distance = Math.hypot(dx, dy)
  if (distance >= R || distance === 0) return
  const nx = dx / distance
  const ny = dy / distance
  game.x = px + nx * R
  game.y = py + ny * R
  const into = game.vx * nx + game.vy * ny
  if (into < 0) {
    const bounce = into < -0.12 ? 1.28 : 1 // small touches settle instead of jittering
    game.vx -= bounce * into * nx
    game.vy -= bounce * into * ny
  }
}

function lose(game: Game) {
  game.time = Math.max(0, game.time - 3000)
  game.popups.push({ x: Math.max(70, Math.min(BOARD_W - 70, game.x)), y: game.y - 16, text: 'Lost! −3 s', color: '#b3202f', life: 1000 })
  game.wait = 600
  placeCandy(game)
}

function win(game: Game) {
  const points = 100 + game.level * 20
  game.score += points
  game.time = Math.min(START_MS, game.time + Math.max(3000, 9000 - game.level * 700))
  game.popups.push({ x: game.jar + game.jarW / 2, y: FLOOR - 46, text: `In the jar! +${points}`, color: '#ffe08a', life: 1100 })
  game.level += 1
  Object.assign(game, makeLevel(game.level))
  game.wait = 800
  placeCandy(game)
}

function roll(game: Game, dt: number) {
  game.vx += Math.sin(game.tilt) * GRAVITY * dt
  game.vy += Math.cos(game.tilt) * GRAVITY * dt
  game.vx *= 1 - 0.0004 * dt
  game.x += game.vx * dt
  game.y += game.vy * dt
  game.spin += (game.vx * dt) / R
  for (const { y, gapFrom, gapTo, chute } of game.shelves) {
    collide(game, chute === 'left' ? LEFT + 4 : LEFT - 20, gapFrom, y, y + 10)
    collide(game, gapTo, chute === 'right' ? RIGHT - 4 : RIGHT + 20, y, y + 10)
  }
  // side walls, open where a chute is
  const open = (side: 'left' | 'right') => game.shelves.some(({ y, chute }) => chute === side && game.y > y - 40 && game.y < y + 6)
  if (!open('left')) collide(game, LEFT - 40, LEFT, 0, BOARD_H)
  if (!open('right')) collide(game, RIGHT, RIGHT + 40, 0, BOARD_H)
  if (game.x < LEFT - R || game.x > RIGHT + R) return lose(game)
  // the floor is solid except for the jar's mouth
  collide(game, LEFT - 20, game.jar, FLOOR, BOARD_H)
  collide(game, game.jar + game.jarW, RIGHT + 20, FLOOR, BOARD_H)
  if (game.y > FLOOR + 10) return win(game)
  for (const star of game.stars) {
    if (!star.taken && Math.hypot(star.x - game.x, star.y - game.y) < R + 13) {
      star.taken = true
      game.score += 25
      game.popups.push({ x: star.x, y: star.y - 14, text: '+25', color: '#ffe08a', life: 700 })
    }
  }
}

function step(game: Game, dt: number) {
  game.t += dt
  game.popups = movePopups(game.popups, dt)
  const aim = game.drag ?? game.keys * MAX_TILT
  game.tilt += (aim - game.tilt) * Math.min(1, dt / 110)
  if (game.wait > 0) {
    game.wait -= dt
    return
  }
  game.time -= dt
  // small fixed steps so a fast candy can never pass through a shelf
  for (let left = dt; left > 0 && game.wait <= 0; left -= 4) roll(game, Math.min(4, left))
  if (game.time <= 0) {
    game.time = 0
    game.over = true
  }
}

function drawCane(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number) {
  ctx.save()
  roundRect(ctx, x1, y, x2 - x1, 10, 5)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.clip()
  ctx.strokeStyle = '#d8343f'
  ctx.lineWidth = 8
  ctx.beginPath()
  for (let x = x1 - 12; x < x2 + 12; x += 20) { ctx.moveTo(x, y + 14); ctx.lineTo(x + 12, y - 4) }
  ctx.stroke()
  ctx.restore()
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#f2a516'
  ctx.beginPath()
  for (let i = 0; i < 10; i += 1) {
    const reach = i % 2 ? 5 : 11
    ctx.lineTo(x + Math.sin((i * Math.PI) / 5) * reach, y - Math.cos((i * Math.PI) / 5) * reach)
  }
  ctx.fill()
}

function draw(ctx: CanvasRenderingContext2D, game: Game) {
  ctx.fillStyle = '#5b2140'
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
  ctx.save()
  // the board leans with your tilt, scaled down a little so its corners stay in view
  ctx.translate(BOARD_W / 2, BOARD_H / 2)
  ctx.rotate(game.tilt * 0.3)
  ctx.scale(0.88, 0.88)
  ctx.translate(-BOARD_W / 2, -BOARD_H / 2)
  ctx.fillStyle = '#f6dfc0'
  roundRect(ctx, 0, 0, BOARD_W, BOARD_H, 22)
  ctx.fill()
  ctx.strokeStyle = '#ebcb9f'
  ctx.lineWidth = 3
  for (let i = 1; i < 8; i += 1) {
    ctx.beginPath()
    ctx.moveTo(LEFT, i * 74); ctx.quadraticCurveTo(BOARD_W / 2, i * 74 + (i % 2 ? 18 : -18), RIGHT, i * 74)
    ctx.stroke()
  }
  ctx.fillStyle = '#9c5a3c'
  roundRect(ctx, 0, 0, LEFT, BOARD_H, 12); ctx.fill()
  roundRect(ctx, RIGHT, 0, LEFT, BOARD_H, 12); ctx.fill()
  // jar under the floor
  ctx.fillStyle = '#9c5a3c'
  ctx.fillRect(LEFT - 4, FLOOR, game.jar - LEFT + 4, BOARD_H - FLOOR - 4)
  ctx.fillRect(game.jar + game.jarW, FLOOR, RIGHT - game.jar - game.jarW + 4, BOARD_H - FLOOR - 4)
  ctx.fillStyle = '#bfe6f5'
  ctx.fillRect(game.jar, FLOOR, game.jarW, BOARD_H - FLOOR - 4)
  ctx.fillStyle = '#1f7a57'
  ctx.textAlign = 'center'
  ctx.font = `800 15px ${UI_FONT}`
  ctx.fillText('JAR', game.jar + game.jarW / 2, FLOOR + 21)
  const bob = Math.sin(game.t / 260) * 4
  ctx.beginPath()
  ctx.moveTo(game.jar + game.jarW / 2 - 10, FLOOR - 32 + bob); ctx.lineTo(game.jar + game.jarW / 2 + 10, FLOOR - 32 + bob); ctx.lineTo(game.jar + game.jarW / 2, FLOOR - 18 + bob)
  ctx.fill()

  for (const { y, gapFrom, gapTo, chute } of game.shelves) {
    drawCane(ctx, LEFT, gapFrom, y)
    drawCane(ctx, gapTo, RIGHT, y)
    if (chute) {
      ctx.fillStyle = '#2c1626'
      const x = chute === 'left' ? 0 : RIGHT
      roundRect(ctx, x, y - 38, LEFT, 42, 6)
      ctx.fill()
      ctx.fillStyle = '#ff8f9b'
      ctx.font = `800 17px ${UI_FONT}`
      ctx.fillText('✕', x + LEFT / 2, y - 11)
    }
  }
  for (const star of game.stars) if (!star.taken) drawStar(ctx, star.x, star.y)
  if (game.wait <= 0 || Math.floor(game.wait / 120) % 2 === 0) {
    ctx.save()
    ctx.translate(game.x, game.y)
    ctx.rotate(game.spin)
    ctx.fillStyle = '#e63b6f'
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 3.5
    ctx.beginPath(); ctx.arc(0, -5, 5, Math.PI / 2, -Math.PI / 2); ctx.arc(0, 5, 5, -Math.PI / 2, Math.PI / 2); ctx.stroke()
    ctx.restore()
  }
  drawPopups(ctx, game.popups)
  ctx.restore()
}

function onPointer(game: Game, type: string, point: Point) {
  if (type === 'up') game.drag = null
  else if (type === 'down' || game.drag !== null) game.drag = Math.max(-1, Math.min(1, (point.x - BOARD_W / 2) / 170)) * MAX_TILT
}

function onKey(game: Game, key: string, down: boolean) {
  const side = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 }[key]
  if (side === undefined) return key === 'ArrowUp' || key === 'ArrowDown' // the page must not scroll mid-game
  if (down) game.keys = side
  else if (game.keys === side) game.keys = 0
  return true
}

export default function CandyTilt() {
  return (
    <CanvasGame<Game>
      board="candyTilt"
      title="Candy Tilt"
      emoji="🍬"
      subtitle="Holiday Corner · roll the candy into the jar."
      label="Candy Tilt game area. Hold the left or right arrow key, or press and slide, to tilt the board."
      howTo={[
        <>Hold <b>←</b> or <b>→</b> to tilt the board. On a phone, press and slide left or right.</>,
        'Roll through the gap in each shelf, then into the jar at the bottom.',
        <>From level 2, a dark chute <b>✕</b> waits past every gap. Roll too fast and you lose the candy and <b>3 seconds</b>.</>,
        <>Stars are <b>+25</b>. Every jar adds points and a few seconds.</>,
        <>Let go to level the board. <b>Esc</b> pauses.</>,
      ]}
      intro={{ title: 'Tilt, don’t drop!', text: 'Tip the board gently and roll the candy into the jar.' }}
      create={create}
      step={step}
      draw={draw}
      onPointer={onPointer}
      onKey={onKey}
      onRelease={(game) => { game.keys = 0; game.drag = null }}
      status={(game) => `${Math.ceil(game.time / 1000)} s · level ${game.level}`}
      summary={(game) => `${game.level - 1} ${game.level === 2 ? 'jar' : 'jars'} filled`}
    />
  )
}
