import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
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
  UI_FONT,
  drawNightSky,
  makeFlakes,
  moveFlakes,
  prepareCanvas,
  readBest,
  saveBestIfBetter,
  toCanvasPoint,
  useAnimationLoop,
  usePauseWhenHidden,
  useRedrawOnResize,
  type Flake,
} from './shared'

// Snowball Toss: drag back to aim (like a slingshot), release to throw. Hit the
// moving targets; 12 snowballs per round. Keyboard: arrows aim, Space throws.

const GAME_ID = 'snowballToss'
const W = 760
const H = 420
const GROUND = H - 40
const LAUNCH = { x: 96, y: GROUND - 52 }
const GRAVITY = 0.0014
const MAX_PULL = 150
const AMMO = 12
const BALL_R = 9

type TargetKind = 'snowman' | 'gift' | 'star'
const TARGET_INFO: Record<TargetKind, { w: number; h: number; points: number; glyph: string; font: number }> = {
  snowman: { w: 46, h: 66, points: 10, glyph: '⛄', font: 70 },
  gift: { w: 38, h: 38, points: 20, glyph: '🎁', font: 40 },
  star: { w: 30, h: 30, points: 30, glyph: '⭐', font: 32 },
}

type Target = { kind: TargetKind; x: number; y: number; baseY: number; vx: number; phase: number; respawnIn: number }
type Ball = { x: number; y: number; vx: number; vy: number }
type Particle = { x: number; y: number; vx: number; vy: number; life: number }
type Popup = { x: number; y: number; text: string; life: number }
type Status = 'ready' | 'playing' | 'paused' | 'over'

type Game = {
  targets: Target[]
  balls: Ball[]
  particles: Particle[]
  popups: Popup[]
  flakes: Flake[]
  ammo: number
  score: number
  hits: number
  streak: number
  aim: { from: { x: number; y: number }; to: { x: number; y: number } } | null
  endIn: number
  t: number
}

function placeTarget(kind: TargetKind): Target {
  const speed = kind === 'snowman' ? 0.05 + Math.random() * 0.05 : kind === 'gift' ? 0.09 + Math.random() * 0.06 : 0.15 + Math.random() * 0.08
  const baseY = kind === 'snowman' ? GROUND - TARGET_INFO.snowman.h / 2 : kind === 'gift' ? 170 + Math.random() * 90 : 70 + Math.random() * 50
  return {
    kind,
    x: 400 + Math.random() * 300,
    y: baseY,
    baseY,
    vx: (Math.random() < 0.5 ? -1 : 1) * speed,
    phase: Math.random() * Math.PI * 2,
    respawnIn: 0,
  }
}

function newGame(): Game {
  return {
    targets: [placeTarget('snowman'), placeTarget('gift'), placeTarget('star')],
    balls: [],
    particles: [],
    popups: [],
    flakes: makeFlakes(50, W, H),
    ammo: AMMO,
    score: 0,
    hits: 0,
    streak: 0,
    aim: null,
    endIn: -1,
    t: 0,
  }
}

/** Launch velocity for a drag (pull back from `from` to `to`). */
function launchVelocity(from: { x: number; y: number }, to: { x: number; y: number }) {
  let dx = from.x - to.x
  let dy = from.y - to.y
  const len = Math.hypot(dx, dy)
  if (len < 1) return null
  const power = Math.min(len, MAX_PULL) / MAX_PULL
  dx /= len
  dy /= len
  if (dx < 0.05) dx = 0.05 // always throw to the right
  const speed = 0.35 + power * 0.75
  const norm = Math.hypot(dx, dy)
  return { vx: (dx / norm) * speed, vy: (dy / norm) * speed, power, len }
}

function draw(ctx: CanvasRenderingContext2D, g: Game) {
  drawNightSky(ctx, W, H, g.flakes)
  ctx.fillStyle = '#eef4fa'
  ctx.fillRect(0, GROUND, W, H - GROUND)

  // the thrower's snow fort and snowball pile
  ctx.fillStyle = '#dbe7f3'
  ctx.beginPath()
  ctx.ellipse(LAUNCH.x - 10, GROUND, 74, 34, 0, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  for (const [x, y] of [[50, GROUND - 6], [64, GROUND - 6], [57, GROUND - 17]]) {
    ctx.beginPath()
    ctx.arc(x, y, 7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.font = `40px ${EMOJI_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('🧤', LAUNCH.x, LAUNCH.y + 8)

  // targets
  for (const t of g.targets) {
    if (t.respawnIn > 0) continue
    const info = TARGET_INFO[t.kind]
    ctx.font = `${info.font}px ${EMOJI_FONT}`
    ctx.fillText(info.glyph, t.x, t.y + (t.kind === 'snowman' ? 4 : 0))
  }

  // aim guide
  if (g.aim && g.ammo > 0) {
    const v = launchVelocity(g.aim.from, g.aim.to)
    if (v) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      let x = LAUNCH.x
      let y = LAUNCH.y
      let vx = v.vx
      let vy = v.vy
      for (let i = 0; i < 9; i++) {
        for (let k = 0; k < 4; k++) {
          x += vx * 15
          y += vy * 15
          vy += GRAVITY * 15
        }
        ctx.globalAlpha = 1 - i / 10
        ctx.beginPath()
        ctx.arc(x, y, 3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(LAUNCH.x, LAUNCH.y, BALL_R, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = `700 13px ${UI_FONT}`
      ctx.fillStyle = '#fde68a'
      ctx.fillText(`Power ${Math.round(v.power * 100)}%`, LAUNCH.x + 10, LAUNCH.y - 34)
    }
  }

  // snowballs
  ctx.fillStyle = '#ffffff'
  for (const b of g.balls) {
    ctx.beginPath()
    ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / 500)
    ctx.beginPath()
    ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.font = `800 18px ${UI_FONT}`
  for (const p of g.popups) {
    ctx.globalAlpha = Math.max(0, p.life / 900)
    ctx.fillStyle = '#fcd34d'
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.globalAlpha = 1
}

function burst(g: Game, x: number, y: number) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2
    const s = 0.05 + Math.random() * 0.18
    g.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.05, life: 500 })
  }
}

function update(g: Game, dt: number): boolean {
  g.t += dt
  moveFlakes(g.flakes, dt, W, H)

  for (const t of g.targets) {
    if (t.respawnIn > 0) {
      t.respawnIn -= dt
      if (t.respawnIn <= 0) Object.assign(t, placeTarget(t.kind))
      continue
    }
    const info = TARGET_INFO[t.kind]
    t.x += t.vx * dt
    if (t.x < 330 + info.w / 2) {
      t.x = 330 + info.w / 2
      t.vx = Math.abs(t.vx)
    } else if (t.x > W - info.w / 2 - 10) {
      t.x = W - info.w / 2 - 10
      t.vx = -Math.abs(t.vx)
    }
    if (t.kind !== 'snowman') t.y = t.baseY + Math.sin(g.t / 500 + t.phase) * (t.kind === 'gift' ? 18 : 10)
  }

  const flying: Ball[] = []
  for (const b of g.balls) {
    b.vy += GRAVITY * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
    let gone = false
    for (const t of g.targets) {
      if (t.respawnIn > 0) continue
      const info = TARGET_INFO[t.kind]
      const nx = Math.max(t.x - info.w / 2, Math.min(b.x, t.x + info.w / 2))
      const ny = Math.max(t.y - info.h / 2, Math.min(b.y, t.y + info.h / 2))
      if (Math.hypot(b.x - nx, b.y - ny) <= BALL_R) {
        g.streak += 1
        const bonus = Math.min(25, (g.streak - 1) * 5)
        const points = info.points + bonus
        g.score += points
        g.hits += 1
        g.popups.push({ x: t.x, y: t.y - info.h / 2 - 8, text: bonus ? `+${points} 🔥` : `+${points}`, life: 900 })
        burst(g, b.x, b.y)
        t.respawnIn = 700
        gone = true
        break
      }
    }
    if (!gone && (b.y >= GROUND - 2 || b.x > W + 20)) {
      if (b.y >= GROUND - 2) burst(g, b.x, GROUND - 2)
      g.streak = 0 // a miss ends the streak
      gone = true
    }
    if (!gone) flying.push(b)
  }
  g.balls = flying

  for (const p of g.particles) {
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vy += 0.0005 * dt
    p.life -= dt
  }
  g.particles = g.particles.filter((p) => p.life > 0)
  for (const p of g.popups) {
    p.life -= dt
    p.y -= dt * 0.04
  }
  g.popups = g.popups.filter((p) => p.life > 0)

  if (g.ammo === 0 && g.balls.length === 0) {
    if (g.endIn < 0) g.endIn = 600
    g.endIn -= dt
    return g.endIn <= 0
  }
  return false
}

export default function SnowballToss() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game>(newGame())
  const statusRef = useRef<Status>('ready')

  const [status, setStatus] = useState<Status>('ready')
  const [hud, setHud] = useState({ score: 0, ammo: AMMO })
  const [best, setBest] = useState(() => readBest(GAME_ID) ?? 0)
  const [result, setResult] = useState<{ score: number; hits: number; newBest: boolean } | null>(null)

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
    // The loop can fire once more after the round ends; never re-score it.
    if (statusRef.current !== 'playing') return
    const g = gameRef.current
    const ended = update(g, dt)
    render()
    setHud((h) => (h.score === g.score && h.ammo === g.ammo ? h : { score: g.score, ammo: g.ammo }))
    if (ended) {
      const isBest = saveBestIfBetter(GAME_ID, g.score)
      if (isBest) setBest(g.score)
      setResult({ score: g.score, hits: g.hits, newBest: isBest && g.score > 0 })
      setStatusBoth('over')
    }
  }, status === 'playing')

  const start = useCallback(() => {
    gameRef.current = newGame()
    setHud({ score: 0, ammo: AMMO })
    setResult(null)
    setStatusBoth('playing')
    stageRef.current?.focus()
  }, [])

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    gameRef.current.aim = null
    setStatusBoth('paused')
  }, [])
  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return
    setStatusBoth('playing')
    stageRef.current?.focus()
  }, [])
  usePauseWhenHidden(pause)

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const g = gameRef.current
    if (statusRef.current !== 'playing' || g.ammo <= 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toCanvasPoint(e, e.currentTarget, W, H)
    g.aim = { from: p, to: p }
  }
  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const g = gameRef.current
    if (!g.aim) return
    g.aim.to = toCanvasPoint(e, e.currentTarget, W, H)
  }
  /** Throws along the current aim. The keyboard keeps its aim for the next throw. */
  function throwSnowball(keepAim = false) {
    const g = gameRef.current
    const aim = g.aim
    if (!keepAim) g.aim = null
    if (!aim || statusRef.current !== 'playing' || g.ammo <= 0) return
    const v = launchVelocity(aim.from, aim.to)
    if (!v || v.len < 12) return // a click without a pull doesn't waste a snowball
    g.balls.push({ x: LAUNCH.x, y: LAUNCH.y, vx: v.vx, vy: v.vy })
    g.ammo -= 1
  }

  /** Arrow keys pull the snowball back: left/right change the power, up/down the angle. */
  function aimWithKeys(key: string) {
    const g = gameRef.current
    if (g.ammo <= 0) return
    const pull = g.aim ? { x: g.aim.from.x - g.aim.to.x, y: g.aim.from.y - g.aim.to.y } : { x: 80, y: -60 }
    let power = Math.min(MAX_PULL, Math.hypot(pull.x, pull.y))
    let angle = Math.atan2(-pull.y, pull.x)
    if (g.aim) {
      if (key === 'ArrowRight') power += 6
      if (key === 'ArrowLeft') power -= 6
      if (key === 'ArrowUp') angle += 0.04
      if (key === 'ArrowDown') angle -= 0.04
    }
    power = Math.max(20, Math.min(MAX_PULL, power))
    angle = Math.max(-0.2, Math.min(1.45, angle))
    g.aim = { from: LAUNCH, to: { x: LAUNCH.x - Math.cos(angle) * power, y: LAUNCH.y + Math.sin(angle) * power } }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault()
      if (statusRef.current === 'playing') pause()
      else resume()
    } else if ((e.key === 'Enter' || e.key === ' ') && statusRef.current !== 'playing') {
      e.preventDefault()
      if (statusRef.current === 'paused') resume()
      else start()
    } else if (e.key.startsWith('Arrow') && statusRef.current === 'playing') {
      e.preventDefault()
      aimWithKeys(e.key)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (e.repeat) return // holding the key must not empty the pile
      if (gameRef.current.aim) throwSnowball(true)
      else aimWithKeys(e.key)
    }
  }

  return (
    <GameShell
      emoji="❄️"
      title="Snowball Toss"
      subtitle="Holiday Corner · aim, pull back and let it fly."
      rank={{ board: 'snowballToss' }}
      aside={
        <>
          <HowTo
            items={[
              <>Press anywhere on the game, <b>drag back</b> (like a slingshot) and <b>release</b> to throw.</>,
              'Pull further for more power. The dots show the path.',
              <>⛄ Snowman <b>+10</b> · 🎁 Gift <b>+20</b> · ⭐ Star <b>+30</b></>,
              <>Hit in a row for a 🔥 bonus. You have {AMMO} snowballs.</>,
              <>Keyboard: <b>arrow keys</b> aim, <b>Space</b> throws, <b>Esc</b> pauses.</>,
            ]}
          />
          <BestNote text={`Best: ${best} points.`} />
        </>
      }
    >
      <HudBar>
        <span className="font-semibold text-neutral-a">
          Score <span className="ml-1 tabular-nums text-primary-a">{hud.score}</span>
        </span>
        <span className="text-neutral-b" aria-label={`${hud.ammo} snowballs left`}>
          {'⚪'.repeat(hud.ammo)}
          <span className="opacity-25">{'⚪'.repeat(AMMO - hud.ammo)}</span>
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
        aria-label="Snowball Toss game area. Drag back and release to throw, or aim with the arrow keys and press Space."
      >
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => throwSnowball()}
          onPointerCancel={() => {
            gameRef.current.aim = null
          }}
          className="col-start-1 row-start-1 block h-auto w-full self-center cursor-crosshair touch-none select-none"
          style={{ aspectRatio: `${W} / ${H}` }}
        />
        {status === 'ready' && (
          <Overlay>
            <p className="text-3xl">❄️🎯</p>
            <h2 className="mt-2 text-lg font-bold text-neutral-a">Snowball fight!</h2>
            <p className="mt-1 text-sm text-neutral-c">Drag back, aim and release. {AMMO} snowballs. Make each one count.</p>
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
            <p className="mt-1 text-sm text-neutral-c">Your snowballs won&apos;t melt.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <PrimaryButton onClick={resume}>
                <Play className="h-4 w-4" /> Resume
              </PrimaryButton>
              <AllGameLink />
            </div>
          </Overlay>
        )}
        {status === 'over' && result && (
          <Overlay>
            <p className="text-3xl">{result.newBest ? '🏆' : '⛄'}</p>
            <h2 className="mt-1 text-lg font-bold text-neutral-a">{result.newBest ? 'New best score!' : 'Out of snowballs!'}</h2>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{result.score}</p>
            <p className="mt-2 text-sm text-neutral-c">
              {result.hits} of {AMMO} throws hit
            </p>
            <p className="text-xs text-neutral-c">Your best: {best}</p>
            <GameResultActions onReplay={start} rankBoard="snowballToss" />
          </Overlay>
        )}
      </div>
    </GameShell>
  )
}
