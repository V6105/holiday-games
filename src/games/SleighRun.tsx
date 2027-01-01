import { useCallback, useRef, useState, type KeyboardEvent } from 'react'
import { Play } from 'lucide-react'
import {
  AllGameLink,
  BestNote,
  EMOJI_FONT,
  GameResultActions,
  GameShell,
  HowTo,
  HudBar,
  Overlay,
  PauseButton,
  PrimaryButton,
  drawNightSky,
  makeFlakes,
  moveFlakes,
  prepareCanvas,
  readBest,
  roundRect,
  saveBestIfBetter,
  useAnimationLoop,
  usePauseWhenHidden,
  useRedrawOnResize,
  type Flake,
} from './shared'

// Sleigh Run: the sleigh slides forward on its own; jump (double jump allowed)
// over chimneys, snowmen and trees and collect stars. It speeds up over time.

const GAME_ID = 'sleighRun'
const W = 760
const H = 360
const GROUND = H - 50
const PLAYER_X = 96
const PLAYER_W = 58
const PLAYER_H = 40
const GRAVITY = 0.0024
const JUMP_V = -0.8
const DOUBLE_JUMP_V = -0.66

type Kind = 'snowman' | 'tree' | 'chimney' | 'gifts'
type Obstacle = { x: number; w: number; h: number; kind: Kind }
type Star = { x: number; y: number; taken: boolean }
type Popup = { x: number; y: number; text: string; life: number }
type Status = 'ready' | 'playing' | 'paused' | 'over'

const KINDS: { kind: Kind; w: number; h: number }[] = [
  { kind: 'snowman', w: 34, h: 46 },
  { kind: 'tree', w: 34, h: 56 },
  { kind: 'chimney', w: 40, h: 52 },
  { kind: 'gifts', w: 34, h: 32 },
]

type Game = {
  y: number // player's bottom edge
  vy: number
  jumpsLeft: number
  speed: number
  distance: number
  sinceSpawn: number
  nextGap: number
  obstacles: Obstacle[]
  stars: Star[]
  starCount: number
  popups: Popup[]
  flakes: Flake[]
  elapsed: number
}

function newGame(): Game {
  return {
    y: GROUND,
    vy: 0,
    jumpsLeft: 2,
    speed: 0.34,
    distance: 0,
    sinceSpawn: 0,
    nextGap: 420,
    obstacles: [],
    stars: [],
    starCount: 0,
    popups: [],
    flakes: makeFlakes(60, W, H),
    elapsed: 0,
  }
}

function scoreOf(g: Game) {
  return Math.floor(g.distance / 25) + g.starCount * 10
}

function drawHills(ctx: CanvasRenderingContext2D, offset: number, baseY: number, amp: number, color: string, period: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, H)
  for (let x = 0; x <= W; x += 8) {
    ctx.lineTo(x, baseY - Math.abs(Math.sin((x + offset) / period)) * amp)
  }
  ctx.lineTo(W, H)
  ctx.closePath()
  ctx.fill()
}

function draw(ctx: CanvasRenderingContext2D, g: Game) {
  drawNightSky(ctx, W, H, g.flakes)
  // moon
  ctx.fillStyle = '#fef9c3'
  ctx.beginPath()
  ctx.arc(W - 90, 60, 26, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1a3358'
  ctx.beginPath()
  ctx.arc(W - 80, 54, 24, 0, Math.PI * 2)
  ctx.fill()

  drawHills(ctx, g.distance * 0.15, GROUND - 40, 50, '#27466e', 140)
  drawHills(ctx, g.distance * 0.4, GROUND - 8, 30, '#c7d7ea', 90)

  // ground
  ctx.fillStyle = '#eef4fa'
  ctx.fillRect(0, GROUND, W, H - GROUND)
  ctx.fillStyle = '#cbd9e8'
  const dashOffset = g.distance % 60
  for (let x = -dashOffset; x < W; x += 60) ctx.fillRect(x, GROUND + 16, 28, 3)

  // obstacles
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  for (const o of g.obstacles) {
    if (o.kind === 'chimney') {
      ctx.fillStyle = '#9a3412'
      roundRect(ctx, o.x, GROUND - o.h, o.w, o.h, 3)
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'
      ctx.lineWidth = 1
      for (let r = 1; r * 10 < o.h; r++) {
        ctx.beginPath()
        ctx.moveTo(o.x, GROUND - r * 10)
        ctx.lineTo(o.x + o.w, GROUND - r * 10)
        ctx.stroke()
      }
      ctx.fillStyle = '#f8fafc'
      roundRect(ctx, o.x - 4, GROUND - o.h - 7, o.w + 8, 9, 4)
      ctx.fill()
    } else {
      const glyph = o.kind === 'snowman' ? '⛄' : o.kind === 'tree' ? '🎄' : '🎁'
      ctx.font = `${o.h + 8}px ${EMOJI_FONT}`
      ctx.fillText(glyph, o.x + o.w / 2, GROUND + 6)
    }
  }

  // stars
  ctx.textBaseline = 'middle'
  ctx.font = `26px ${EMOJI_FONT}`
  for (const s of g.stars) if (!s.taken) ctx.fillText('⭐', s.x, s.y)

  // player
  ctx.save()
  ctx.translate(PLAYER_X + PLAYER_W / 2, g.y - PLAYER_H / 2)
  ctx.rotate(Math.max(-0.25, Math.min(0.25, g.vy * 0.35)))
  ctx.textBaseline = 'middle'
  ctx.font = `26px ${EMOJI_FONT}`
  ctx.fillText('🎅', 4, -14)
  // the sled glyph's curled front points left; mirror it so it faces the way it travels
  ctx.scale(-1, 1)
  ctx.font = `44px ${EMOJI_FONT}`
  ctx.fillText('🛷', 0, 4)
  ctx.restore()

  // popups
  ctx.font = `800 16px system-ui, "Segoe UI", sans-serif`
  ctx.textBaseline = 'alphabetic'
  for (const p of g.popups) {
    ctx.globalAlpha = Math.max(0, p.life / 700)
    ctx.fillStyle = '#fcd34d'
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.globalAlpha = 1
}

/** Advances the run by dt ms; returns true when the sleigh has crashed. */
function update(g: Game, dt: number): boolean {
  g.elapsed += dt
  g.speed = Math.min(0.8, 0.34 + g.elapsed * 0.000006)
  const dx = g.speed * dt
  g.distance += dx
  moveFlakes(g.flakes, dt, W, H)

  g.vy += GRAVITY * dt
  g.y += g.vy * dt
  if (g.y >= GROUND) {
    g.y = GROUND
    g.vy = 0
    g.jumpsLeft = 2
  }

  // spawn obstacles (and sometimes a line of stars) at speed-scaled gaps
  g.sinceSpawn += dx
  if (g.sinceSpawn >= g.nextGap) {
    g.sinceSpawn = 0
    g.nextGap = 300 + Math.random() * 340 + g.speed * 260
    const pick = KINDS[Math.floor(Math.random() * KINDS.length)]
    const h = pick.kind === 'chimney' ? 44 + Math.random() * 22 : pick.h
    g.obstacles.push({ x: W + 20, w: pick.w, h, kind: pick.kind })
    if (Math.random() < 0.55) {
      const height = 80 + Math.random() * 70
      for (let i = 0; i < 3; i++) g.stars.push({ x: W + 20 + g.nextGap / 2 + i * 34, y: GROUND - height, taken: false })
    }
  }

  for (const o of g.obstacles) o.x -= dx
  for (const s of g.stars) s.x -= dx
  g.obstacles = g.obstacles.filter((o) => o.x + o.w > -20)
  g.stars = g.stars.filter((s) => s.x > -20 && !s.taken)

  // collisions (hitboxes shrunk a little so near-misses feel fair)
  const px1 = PLAYER_X + 10
  const px2 = PLAYER_X + PLAYER_W - 8
  const py1 = g.y - PLAYER_H + 8
  const py2 = g.y - 2
  for (const s of g.stars) {
    if (s.x > px1 - 12 && s.x < px2 + 12 && s.y > py1 - 14 && s.y < py2 + 14) {
      s.taken = true
      g.starCount += 1
      g.popups.push({ x: s.x, y: s.y - 10, text: '+10', life: 700 })
    }
  }
  for (const p of g.popups) {
    p.life -= dt
    p.y -= dt * 0.04
  }
  g.popups = g.popups.filter((p) => p.life > 0)

  for (const o of g.obstacles) {
    const ox1 = o.x + 5
    const ox2 = o.x + o.w - 5
    const oy1 = GROUND - o.h + 6
    if (px2 > ox1 && px1 < ox2 && py2 > oy1 && py1 < GROUND) return true
  }
  return false
}

export default function SleighRun() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game>(newGame())
  const statusRef = useRef<Status>('ready')

  const [status, setStatus] = useState<Status>('ready')
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => readBest(GAME_ID) ?? 0)
  const [newBest, setNewBest] = useState(false)

  const render = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas && prepareCanvas(canvas, W, H)
    if (ctx) draw(ctx, gameRef.current)
  }, [])
  useRedrawOnResize(canvasRef, render)

  const setStatusBoth = (s: Status) => {
    statusRef.current = s
    setStatus(s)
  }

  useAnimationLoop((dt) => {
    // The loop can fire once more after the run ends; never re-score a finished run.
    if (statusRef.current !== 'playing') return
    const g = gameRef.current
    const crashed = update(g, dt)
    render()
    const sc = scoreOf(g)
    setScore((prev) => (prev === sc ? prev : sc))
    if (crashed) {
      const isBest = saveBestIfBetter(GAME_ID, sc)
      if (isBest) setBest(sc)
      setNewBest(isBest && sc > 0)
      setStatusBoth('over')
    }
  }, status === 'playing')

  const start = useCallback(() => {
    gameRef.current = newGame()
    setScore(0)
    setNewBest(false)
    setStatusBoth('playing')
    stageRef.current?.focus()
  }, [])

  const jump = useCallback(() => {
    if (statusRef.current !== 'playing') return
    const g = gameRef.current
    if (g.jumpsLeft <= 0) return
    g.vy = g.jumpsLeft === 2 ? JUMP_V : DOUBLE_JUMP_V
    g.jumpsLeft -= 1
  }, [])

  const pause = useCallback(() => {
    if (statusRef.current === 'playing') setStatusBoth('paused')
  }, [])
  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return
    setStatusBoth('playing')
    stageRef.current?.focus()
  }, [])
  usePauseWhenHidden(pause)

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault()
      if (statusRef.current === 'playing') pause()
      else resume()
      return
    }
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'Enter') {
      e.preventDefault()
      if (e.repeat) return // holding the key must not use up the double jump
      if (statusRef.current === 'playing') jump()
      else if (statusRef.current === 'paused') resume()
      else start()
    }
  }

  return (
    <GameShell
      emoji="🛷"
      title="Sleigh Run"
      subtitle="Holiday Corner · help Santa's sleigh across the snowy roofs."
      rank={{ board: 'sleighRun' }}
      aside={
        <>
          <HowTo
            items={[
              <>Press <b>Space</b> / <b>↑</b> or click to jump. Jump again in the air for a <b>double jump</b>.</>,
              'Jump over chimneys, snowmen, trees and gifts. One bump ends the run.',
              <>Grab ⭐ stars for <b>+10</b> each.</>,
              'The sleigh keeps getting faster.',
              <><b>Esc</b> pauses. Switching tabs pauses too.</>,
            ]}
          />
          <BestNote text={`Best run: ${best} points.`} />
        </>
      }
    >
      <HudBar>
        <span className="font-semibold text-neutral-a">
          Score <span className="ml-1 tabular-nums text-primary-a">{score}</span>
        </span>
        {status === 'playing' ? (
          <PauseButton onPause={pause} />
        ) : (
          <span className="text-xs text-neutral-c">🏆 Best {best}</span>
        )}
      </HudBar>
      <div
        ref={stageRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl border border-neutral-e bg-[#0b1d3a] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-a/40"
        aria-label="Sleigh Run game area. Press space to jump."
      >
        <canvas
          ref={canvasRef}
          onPointerDown={jump}
          className="col-start-1 row-start-1 block h-auto w-full self-center cursor-pointer touch-none select-none"
          style={{ aspectRatio: `${W} / ${H}` }}
        />
        {status === 'ready' && (
          <Overlay>
            <p className="text-3xl">🎅🛷</p>
            <h2 className="mt-2 text-lg font-bold text-neutral-a">Ready for the night run?</h2>
            <p className="mt-1 text-sm text-neutral-c">Jump over everything in the way and collect stars.</p>
            <div className="mt-4">
              <PrimaryButton onClick={start}>
                <Play className="h-4 w-4" /> Start
              </PrimaryButton>
            </div>
          </Overlay>
        )}
        {status === 'paused' && (
          <Overlay>
            <h2 className="text-lg font-bold text-neutral-a">Paused</h2>
            <p className="mt-1 text-sm text-neutral-c">Santa is waiting.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <PrimaryButton onClick={resume}>
                <Play className="h-4 w-4" /> Resume
              </PrimaryButton>
              <AllGameLink />
            </div>
          </Overlay>
        )}
        {status === 'over' && (
          <Overlay>
            <p className="text-3xl">{newBest ? '🏆' : '💥'}</p>
            <h2 className="mt-1 text-lg font-bold text-neutral-a">{newBest ? 'New best run!' : 'Bump! Run over'}</h2>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{score}</p>
            <p className="text-xs text-neutral-c">Your best: {best}</p>
            <GameResultActions onReplay={start} rankBoard="sleighRun" />
          </Overlay>
        )}
      </div>
    </GameShell>
  )
}
