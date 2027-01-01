import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Play } from 'lucide-react'
import {
  AllGameLink,
  BestNote,
  GameResultActions,
  GameShell,
  HowTo,
  HudBar,
  Overlay,
  PauseButton,
  PrimaryButton,
  UI_FONT,
  drawNightSky,
  formatClock,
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

// Ornament Pop: ornaments appear on the tree for a moment; click them before they
// vanish. Gold ones are worth more; clicking coal costs points.

const GAME_ID = 'ornamentPop'
const W = 720
const H = 520
const ROUND_MS = 60_000
const RADIUS = 21
const HIT_RADIUS = 30
const COLORS = ['#ef4444', '#3b82f6', '#a855f7', '#22c55e', '#f97316', '#ec4899']

const SLOTS: [number, number][] = [
  [360, 140], [326, 196], [396, 196], [290, 262], [360, 252], [430, 262],
  [254, 318], [330, 308], [400, 314], [468, 306], [222, 410], [300, 398],
  [380, 410], [456, 400], [520, 412],
]
const LIGHTS: [number, number][] = Array.from({ length: 26 }, (_, i) => {
  const t = i / 25
  const layer = Math.floor(t * 3)
  const yBase = [205, 335, 440][Math.min(2, layer)]
  const half = [95, 150, 205][Math.min(2, layer)]
  const local = (t * 3) % 1
  return [360 - half + local * half * 2, yBase - Math.sin(local * Math.PI) * 18 + 6]
})

type Kind = 'normal' | 'gold' | 'coal'
type Ornament = { slot: number; kind: Kind; color: string; age: number; life: number }
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string }
type Popup = { x: number; y: number; text: string; color: string; life: number }
type Status = 'ready' | 'playing' | 'paused' | 'over'

type Game = {
  ornaments: Ornament[]
  particles: Particle[]
  popups: Popup[]
  flakes: Flake[]
  elapsed: number
  spawnIn: number
  score: number
  combo: number
  popped: number
  coalHit: number
  flash: number
}

function newGame(): Game {
  return {
    ornaments: [],
    particles: [],
    popups: [],
    flakes: makeFlakes(50, W, H),
    elapsed: 0,
    spawnIn: 500,
    score: 0,
    combo: 0,
    popped: 0,
    coalHit: 0,
    flash: 0,
  }
}

function drawTree(ctx: CanvasRenderingContext2D, t: number) {
  // ground
  ctx.fillStyle = '#e8f0f8'
  ctx.beginPath()
  ctx.ellipse(W / 2, H - 6, W * 0.62, 46, 0, 0, Math.PI * 2)
  ctx.fill()
  // trunk
  ctx.fillStyle = '#78350f'
  ctx.fillRect(338, 448, 44, 52)
  const layers = [
    { top: 70, base: 225, half: 118 },
    { top: 150, base: 350, half: 178 },
    { top: 245, base: 460, half: 240 },
  ]
  for (const l of layers) {
    ctx.fillStyle = '#166534'
    ctx.beginPath()
    ctx.moveTo(360, l.top)
    ctx.lineTo(360 + l.half, l.base)
    ctx.lineTo(360 - l.half, l.base)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#15803d'
    ctx.beginPath()
    ctx.moveTo(360, l.top)
    ctx.lineTo(360 + l.half, l.base)
    ctx.lineTo(360, l.base)
    ctx.closePath()
    ctx.fill()
  }
  // twinkling lights
  LIGHTS.forEach(([x, y], i) => {
    const a = 0.45 + 0.55 * Math.abs(Math.sin(t / 420 + i * 1.7))
    ctx.fillStyle = `rgba(253, 224, 71, ${a})`
    ctx.beginPath()
    ctx.arc(x, y, 3.2, 0, Math.PI * 2)
    ctx.fill()
  })
  // star
  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 26 : 11
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    ctx.lineTo(360 + Math.cos(a) * r, 62 + Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
}

function drawOrnament(ctx: CanvasRenderingContext2D, o: Ornament) {
  const [x, y] = SLOTS[o.slot]
  const grow = Math.min(1, o.age / 150)
  const shrink = Math.min(1, (o.life - o.age) / 200)
  const r = RADIUS * Math.max(0, Math.min(grow, shrink))
  if (r <= 0.5) return
  ctx.save()
  if (o.kind === 'coal') {
    ctx.fillStyle = '#111827'
    ctx.beginPath()
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      const rr = r * (0.82 + ((i * 37) % 10) / 40)
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.beginPath()
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.22, 0, Math.PI * 2)
    ctx.fill()
  } else {
    const gold = o.kind === 'gold'
    if (gold) {
      ctx.shadowColor = '#fde047'
      ctx.shadowBlur = 18
    }
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.25, gold ? '#fde047' : o.color)
    g.addColorStop(1, gold ? '#a16207' : o.color)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#d4d4d8'
    ctx.fillRect(x - r * 0.25, y - r - 5 * (r / RADIUS), r * 0.5, 6 * (r / RADIUS))
  }
  ctx.restore()
}

function draw(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  drawNightSky(ctx, W, H, g.flakes)
  drawTree(ctx, t)
  for (const o of g.ornaments) drawOrnament(ctx, o)
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / 500)
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.font = `800 18px ${UI_FONT}`
  ctx.textAlign = 'center'
  for (const p of g.popups) {
    ctx.globalAlpha = Math.max(0, p.life / 800)
    ctx.fillStyle = p.color
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.globalAlpha = 1
  if (g.flash > 0) {
    ctx.fillStyle = `rgba(17,24,39,${(g.flash / 300) * 0.35})`
    ctx.fillRect(0, 0, W, H)
  }
}

function update(g: Game, dt: number): boolean {
  g.elapsed += dt
  const progress = Math.min(1, g.elapsed / ROUND_MS)
  moveFlakes(g.flakes, dt, W, H)

  g.spawnIn -= dt
  const maxOnTree = 3 + Math.round(progress * 3)
  if (g.spawnIn <= 0 && g.ornaments.length < maxOnTree) {
    // Kept gentle on purpose: a new ornament every ~1.0 s at the start, ~0.65 s at the end.
    g.spawnIn = 950 - progress * 400 + Math.random() * 200
    const used = new Set(g.ornaments.map((o) => o.slot))
    const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i))
    if (free.length) {
      const roll = Math.random()
      const kind: Kind = roll < 0.1 ? 'gold' : roll < 0.1 + 0.13 + progress * 0.07 ? 'coal' : 'normal'
      g.ornaments.push({
        slot: free[Math.floor(Math.random() * free.length)],
        kind,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        age: 0,
        // How long an ornament stays: 2.6 s -> 1.8 s (gold 1.8 s -> 1.2 s) over the round.
        life: (kind === 'gold' ? 1800 : 2600) - progress * (kind === 'gold' ? 600 : 800),
      })
    }
  }

  const kept: Ornament[] = []
  for (const o of g.ornaments) {
    o.age += dt
    if (o.age >= o.life) {
      if (o.kind !== 'coal') g.combo = 0 // let one get away: streak resets
      continue
    }
    kept.push(o)
  }
  g.ornaments = kept

  for (const p of g.particles) {
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vy += 0.0006 * dt
    p.life -= dt
  }
  g.particles = g.particles.filter((p) => p.life > 0)
  for (const p of g.popups) {
    p.life -= dt
    p.y -= dt * 0.04
  }
  g.popups = g.popups.filter((p) => p.life > 0)
  g.flash = Math.max(0, g.flash - dt)
  return g.elapsed >= ROUND_MS
}

function tap(g: Game, x: number, y: number, hitRadius: number) {
  let hit: Ornament | null = null
  let bestDist = hitRadius
  for (const o of g.ornaments) {
    const [ox, oy] = SLOTS[o.slot]
    const d = Math.hypot(ox - x, oy - y)
    if (d <= bestDist) {
      bestDist = d
      hit = o
    }
  }
  if (!hit) return
  const [ox, oy] = SLOTS[hit.slot]
  g.ornaments = g.ornaments.filter((o) => o !== hit)
  if (hit.kind === 'coal') {
    g.score = Math.max(0, g.score - 15)
    g.combo = 0
    g.coalHit += 1
    g.flash = 300
    g.popups.push({ x: ox, y: oy - 26, text: 'Coal! −15', color: '#fca5a5', life: 800 })
    return
  }
  const points = hit.kind === 'gold' ? 30 : 10 + Math.min(g.combo, 10)
  g.score += points
  g.combo += 1
  g.popped += 1
  g.popups.push({ x: ox, y: oy - 26, text: `+${points}`, color: hit.kind === 'gold' ? '#fde047' : '#bbf7d0', life: 800 })
  const color = hit.kind === 'gold' ? '#fde047' : hit.color
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const s = 0.12 + Math.random() * 0.12
    g.particles.push({ x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 500, color })
  }
}

export default function OrnamentPop() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game>(newGame())
  const statusRef = useRef<Status>('ready')

  const [status, setStatus] = useState<Status>('ready')
  const [hud, setHud] = useState({ score: 0, combo: 0, seconds: ROUND_MS / 1000 })
  const [best, setBest] = useState(() => readBest(GAME_ID) ?? 0)
  const [result, setResult] = useState<{
    score: number
    popped: number
    coal: number
    newBest: boolean
  } | null>(null)

  const render = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas && prepareCanvas(canvas, W, H)
    if (ctx) draw(ctx, gameRef.current, performance.now())
  }, [])
  useRedrawOnResize(canvasRef, render)

  const setStatusBoth = (s: Status) => {
    statusRef.current = s
    setStatus(s)
  }

  useAnimationLoop((dt) => {
    if (statusRef.current !== 'playing') return
    const g = gameRef.current
    const ended = update(g, dt)
    render()
    const seconds = Math.ceil((ROUND_MS - g.elapsed) / 1000)
    setHud((h) => (h.score === g.score && h.combo === g.combo && h.seconds === seconds ? h : { score: g.score, combo: g.combo, seconds }))
    if (ended) {
      const isBest = saveBestIfBetter(GAME_ID, g.score)
      if (isBest) setBest(g.score)
      setResult({ score: g.score, popped: g.popped, coal: g.coalHit, newBest: isBest && g.score > 0 })
      setStatusBoth('over')
    }
  }, status === 'playing')

  const start = useCallback(() => {
    gameRef.current = newGame()
    setHud({ score: 0, combo: 0, seconds: ROUND_MS / 1000 })
    setResult(null)
    setStatusBoth('playing')
    stageRef.current?.focus()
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

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (statusRef.current !== 'playing') return
    const p = toCanvasPoint(e, e.currentTarget, W, H)
    // On small screens the tree is drawn smaller; keep the tap target at least
    // ~22 CSS px around each ornament so phones stay playable.
    const scale = W / e.currentTarget.getBoundingClientRect().width
    tap(gameRef.current, p.x, p.y, Math.max(HIT_RADIUS, 22 * scale))
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault()
      if (statusRef.current === 'playing') pause()
      else resume()
    } else if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && statusRef.current !== 'playing') {
      e.preventDefault()
      if (statusRef.current === 'paused') resume()
      else start()
    }
  }

  return (
    <GameShell
      emoji="🎄"
      title="Ornament Pop"
      subtitle="Holiday Corner · pop the ornaments before they disappear."
      rank={{ board: GAME_ID }}
      aside={
        <>
          <HowTo
            items={[
              'Ornaments appear on the tree for a moment. Click them to pop!',
              <>Pop several in a row for a 🔥 streak bonus.</>,
              <><b>Gold</b> ornaments are worth <b>+30</b> but vanish faster.</>,
              <>Don&apos;t click the <b>coal</b>: it costs 15 points.</>,
              <>A round lasts 60 seconds. <b>Esc</b> pauses.</>,
            ]}
          />
          <BestNote text={`Best: ${best} points.`} />
        </>
      }
    >
      <HudBar>
        <span className="font-semibold text-neutral-a">
          Score <span className="ml-1 tabular-nums text-primary-a">{hud.score}</span>
          {hud.combo >= 3 && <span className="ml-2 text-xs font-bold text-green-600">🔥 x{hud.combo}</span>}
        </span>
        <span className="font-semibold tabular-nums text-neutral-a">⏱ {formatClock(hud.seconds)}</span>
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
        aria-label="Ornament Pop game area. Click the ornaments."
      >
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          className="col-start-1 row-start-1 block h-auto w-full self-center cursor-pointer touch-none select-none"
          style={{ aspectRatio: `${W} / ${H}` }}
        />
        {status === 'ready' && (
          <Overlay>
            <p className="text-3xl">🎄✨</p>
            <h2 className="mt-2 text-lg font-bold text-neutral-a">Pop the ornaments!</h2>
            <p className="mt-1 text-sm text-neutral-c">Quick fingers win. Gold is a bonus, coal is a trap. 60 seconds.</p>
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
            <p className="mt-1 text-sm text-neutral-c">The tree waits for you.</p>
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
            <p className="text-3xl">{result.newBest ? '🏆' : '🎄'}</p>
            <h2 className="mt-1 text-lg font-bold text-neutral-a">
              {result.newBest ? 'New best score!' : "Time's up!"}
            </h2>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{result.score}</p>
            <p className="mt-2 text-sm text-neutral-c">
              {result.popped} ornaments popped · {result.coal} coal clicked
            </p>
            <p className="text-xs text-neutral-c">Your best: {best}</p>
            <GameResultActions onReplay={start} rankBoard={GAME_ID} />
          </Overlay>
        )}
      </div>
    </GameShell>
  )
}
