import { useCallback, useRef, useState, type KeyboardEvent } from 'react'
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

// Gift Stack: a gift box slides left and right; drop it onto the pile. Only the
// part that lands on the box below stays, so the tower narrows with each miss.

const GAME_ID = 'giftStack'
const W = 480
const H = 640
const BOX_H = 30
const GROUND = H - 46
const BASE_W = 220
const PERFECT_PX = 5
const COLORS = ['#dc2626', '#16a34a', '#2563eb', '#d97706', '#9333ea', '#0891b2', '#db2777']

type Box = { x: number; w: number; color: string }
type Piece = { x: number; y: number; w: number; vy: number; color: string; spin: number; angle: number }
type Popup = { x: number; y: number; text: string; life: number }
type Status = 'ready' | 'playing' | 'paused' | 'over'

type Game = {
  boxes: Box[]
  moving: Box & { dir: number; speed: number }
  pieces: Piece[]
  popups: Popup[]
  flakes: Flake[]
  camY: number
  perfectStreak: number
}

function topOf(level: number) {
  return GROUND - (level + 1) * BOX_H
}

function newMoving(level: number, w: number): Game['moving'] {
  const fromLeft = level % 2 === 1
  return {
    x: fromLeft ? -w * 0.2 : W - w * 0.8,
    w,
    color: COLORS[level % COLORS.length],
    dir: fromLeft ? 1 : -1,
    speed: Math.min(0.5, 0.17 + level * 0.009),
  }
}

function newGame(): Game {
  return {
    boxes: [{ x: (W - BASE_W) / 2, w: BASE_W, color: '#b91c1c' }],
    moving: newMoving(1, BASE_W),
    pieces: [],
    popups: [],
    flakes: makeFlakes(50, W, H),
    camY: 0,
    perfectStreak: 0,
  }
}

function drawBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color: string, bow: boolean) {
  ctx.fillStyle = color
  roundRect(ctx, x, y, w, BOX_H - 2, 4)
  ctx.fill()
  // shine
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(x + 3, y + 3, Math.max(0, w - 6), 5)
  // ribbon
  ctx.fillStyle = '#fde68a'
  const rw = Math.min(10, w * 0.14)
  ctx.fillRect(x + w / 2 - rw / 2, y, rw, BOX_H - 2)
  if (bow && w > 30) {
    ctx.beginPath()
    ctx.ellipse(x + w / 2 - 8, y - 4, 8, 5, -0.5, 0, Math.PI * 2)
    ctx.ellipse(x + w / 2 + 8, y - 4, 8, 5, 0.5, 0, Math.PI * 2)
    ctx.fill()
  }
}

function draw(ctx: CanvasRenderingContext2D, g: Game) {
  drawNightSky(ctx, W, H, g.flakes)

  ctx.save()
  ctx.translate(0, g.camY)
  // snowy ground
  ctx.fillStyle = '#e8f0f8'
  ctx.fillRect(-10, GROUND, W + 20, H)
  g.boxes.forEach((b, i) => drawBox(ctx, b.x, topOf(i), b.w, b.color, false))
  drawBox(ctx, g.moving.x, topOf(g.boxes.length), g.moving.w, g.moving.color, true)
  for (const p of g.pieces) {
    ctx.save()
    ctx.translate(p.x + p.w / 2, p.y + BOX_H / 2)
    ctx.rotate(p.angle)
    drawBox(ctx, -p.w / 2, -BOX_H / 2, p.w, p.color, false)
    ctx.restore()
  }
  ctx.font = `800 20px ${UI_FONT}`
  ctx.textAlign = 'center'
  for (const p of g.popups) {
    ctx.globalAlpha = Math.max(0, p.life / 900)
    ctx.fillStyle = '#fcd34d'
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.globalAlpha = 1
  ctx.restore()
}

export default function GiftStack() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game>(newGame())
  const statusRef = useRef<Status>('ready')
  const settleUntil = useRef(0)

  const [status, setStatus] = useState<Status>('ready')
  const [height, setHeight] = useState(0)
  const [looping, setLooping] = useState(false)
  const [best, setBest] = useState(() => readBest(GAME_ID) ?? 0)
  const [newBest, setNewBest] = useState(false)

  const render = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas && prepareCanvas(canvas, W, H)
    if (ctx) draw(ctx, gameRef.current)
  }, [])
  useRedrawOnResize(canvasRef, render)

  const step = (dt: number, now: number) => {
    const g = gameRef.current
    moveFlakes(g.flakes, dt, W, H)
    if (statusRef.current === 'playing') {
      const m = g.moving
      m.x += m.dir * m.speed * dt
      if (m.x < -m.w * 0.3) {
        m.x = -m.w * 0.3
        m.dir = 1
      } else if (m.x > W - m.w * 0.7) {
        m.x = W - m.w * 0.7
        m.dir = -1
      }
    }
    for (const p of g.pieces) {
      p.vy += 0.0016 * dt
      p.y += p.vy * dt
      p.angle += p.spin * dt
    }
    g.pieces = g.pieces.filter((p) => p.y + g.camY < H + 60)
    for (const p of g.popups) {
      p.life -= dt
      p.y -= dt * 0.03
    }
    g.popups = g.popups.filter((p) => p.life > 0)
    // keep the moving box about a third of the way down the screen
    const targetCam = Math.max(0, H * 0.36 - topOf(g.boxes.length))
    g.camY += (targetCam - g.camY) * Math.min(1, dt / 160)
    render()
    if (statusRef.current === 'over' && now > settleUntil.current) setLooping(false)
  }
  useAnimationLoop(step, looping)

  const start = useCallback(() => {
    gameRef.current = newGame()
    statusRef.current = 'playing'
    setStatus('playing')
    setHeight(0)
    setNewBest(false)
    setLooping(true)
    stageRef.current?.focus()
  }, [])

  const drop = useCallback(() => {
    if (statusRef.current !== 'playing') return
    const g = gameRef.current
    const m = g.moving
    const prev = g.boxes[g.boxes.length - 1]
    const level = g.boxes.length
    const y = topOf(level)
    const left = Math.max(m.x, prev.x)
    const right = Math.min(m.x + m.w, prev.x + prev.w)
    const overlap = right - left

    if (overlap <= 0) {
      g.pieces.push({ x: m.x, y, w: m.w, vy: 0, color: m.color, spin: m.dir * 0.003, angle: 0 })
      m.w = 0
      statusRef.current = 'over'
      settleUntil.current = performance.now() + 1400
      const stacked = g.boxes.length - 1
      const isBest = saveBestIfBetter(GAME_ID, stacked)
      if (isBest) setBest(stacked)
      setNewBest(isBest && stacked > 0)
      setStatus('over')
      return
    }

    let placed: Box
    if (Math.abs(m.x - prev.x) <= PERFECT_PX) {
      g.perfectStreak += 1
      // three perfect drops in a row win back a little width
      const w = g.perfectStreak >= 3 ? Math.min(BASE_W, prev.w + 10) : prev.w
      placed = { x: prev.x - (w - prev.w) / 2, w, color: m.color }
      g.popups.push({ x: prev.x + prev.w / 2, y: y - 8, text: g.perfectStreak >= 3 ? 'Perfect! +width' : 'Perfect!', life: 900 })
    } else {
      g.perfectStreak = 0
      placed = { x: left, w: overlap, color: m.color }
      const cut = m.x < prev.x ? { x: m.x, w: prev.x - m.x } : { x: right, w: m.x + m.w - right }
      g.pieces.push({ x: cut.x, y, w: cut.w, vy: 0, color: m.color, spin: (m.x < prev.x ? -1 : 1) * 0.004, angle: 0 })
    }
    g.boxes.push(placed)
    g.moving = newMoving(g.boxes.length, placed.w)
    setHeight(g.boxes.length - 1)
  }, [])

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    statusRef.current = 'paused'
    setStatus('paused')
    setLooping(false)
  }, [])

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return
    statusRef.current = 'playing'
    setStatus('playing')
    setLooping(true)
    stageRef.current?.focus()
  }, [])

  usePauseWhenHidden(pause)

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (statusRef.current === 'playing') pause()
      else resume()
      return
    }
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      if (e.repeat) return // holding the key must not drop a box 30 times a second
      if (statusRef.current === 'playing') drop()
      else if (statusRef.current === 'paused') resume()
      else start()
    }
  }

  return (
    <GameShell
      emoji="🎁"
      title="Gift Stack"
      subtitle="Holiday Corner · build the tallest tower of gifts."
      rank={{ board: 'giftStack' }}
      aside={
        <>
          <HowTo
            items={[
              <>Click, tap or press <b>Space</b> to drop the swinging gift.</>,
              'Only the part resting on the box below stays; the rest falls off.',
              <>Land it exactly on top for a <b>Perfect!</b> Three in a row win back some width.</>,
              'Miss the tower completely and the round ends.',
              <>Tap <b>Pause</b> or press <b>Esc</b> to take a break. Switching tabs pauses too.</>,
            ]}
          />
          <BestNote text={`Best tower: ${best} ${best === 1 ? 'box' : 'boxes'}.`} />
        </>
      }
    >
      <div className="gift-stack-panel mx-auto max-w-[480px]">
        <HudBar>
          <span className="font-semibold text-neutral-a">
            Height <span className="ml-1 tabular-nums text-primary-a">{height}</span>
          </span>
          <span className="text-xs text-neutral-c">🏆 Best {best}</span>
          {status === 'playing' && (
            <PauseButton onPause={pause} />
          )}
        </HudBar>
        <div
          ref={stageRef}
          tabIndex={0}
          onKeyDown={onKeyDown}
          className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl border border-neutral-e bg-[#0b1d3a] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-a/40"
          aria-label="Gift Stack game area. Press space or click to drop the gift."
        >
          <canvas
            ref={canvasRef}
            onPointerDown={drop}
            className="col-start-1 row-start-1 block h-auto w-full self-center cursor-pointer touch-none select-none"
            style={{ aspectRatio: `${W} / ${H}` }}
          />
          {status === 'ready' && (
            <Overlay>
              <p className="text-3xl">🎁🎁🎁</p>
              <h2 className="mt-2 text-lg font-bold text-neutral-a">Stack the gifts!</h2>
              <p className="mt-1 text-sm text-neutral-c">Drop each swinging gift right on top of the last one. How high can you go?</p>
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
              <p className="mt-1 text-sm text-neutral-c">The gift waits for you.</p>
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
              <p className="text-3xl">{newBest ? '🏆' : '🎄'}</p>
              <h2 className="mt-1 text-lg font-bold text-neutral-a">{newBest ? 'New best tower!' : 'Tower complete'}</h2>
              <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{height} {height === 1 ? 'box' : 'boxes'}</p>
              <p className="text-xs text-neutral-c">Your best: {best}</p>
              <GameResultActions onReplay={start} rankBoard="giftStack" />
            </Overlay>
          )}
        </div>
      </div>
    </GameShell>
  )
}
