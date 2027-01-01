import { useEffect, useRef, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CircleHelp, LayoutGrid, Pause, RotateCcw } from 'lucide-react'
import { HOLIDAY_HOME_PATH, getPlayer } from './player'
import { RankLine, TopThree, isRanked, submitScore } from './leaderboard'
import './holiday.css'

// Shared pieces for the Holiday Corner games.
//
// Every game follows the same isolation rules: it lives on its own lazily loaded
// route, animates only while being played, pauses when the tab is hidden, reads
// keys only while its own area has focus. Best scores are kept in this browser
// (see leaderboard.tsx). A game makes no network calls.

// ---------------------------------------------------------------- best scores

function userKey() {
  return getPlayer()
}

/** Storage key for a game's best score. */
export function bestKey(gameId: string) {
  return `holiday:${gameId}:best:${userKey()}`
}

/**
 * Reads a stored best score. Stored data is untrusted: only whole numbers from
 * `min` up to a sane maximum are accepted, so a hand-edited "Infinity", "-5" or ""
 * can never become a best that is impossible to beat. Move counts pass `min = 1`.
 */
export function readBest(gameId: string, min = 0): number | null {
  try {
    const raw = localStorage.getItem(bestKey(gameId))
    if (raw == null || raw.trim() === '') return null
    const n = Number(raw)
    return Number.isInteger(n) && n >= min && n <= 1_000_000_000 ? n : null
  } catch {
    return null
  }
}

/** Saves `value` if it beats the stored best. Returns true when it is a new best. */
export function saveBestIfBetter(gameId: string, value: number, lowerIsBetter = false): boolean {
  const previous = readBest(gameId, lowerIsBetter ? 1 : 0)
  const better = previous == null || (lowerIsBetter ? value < previous : value > previous)
  if (better) {
    try {
      localStorage.setItem(bestKey(gameId), String(value))
    } catch {
      // Storage blocked: the score just isn't remembered.
    }
  }
  if (isRanked(gameId)) submitScore(gameId, Math.max(value, previous ?? 0))
  return better
}

// ---------------------------------------------------------------- canvas helpers

/**
 * Sizes the canvas backing store to the exact device-pixel size it is shown at
 * (Windows 125%/150% scaling, zoom, any container width) and maps the game's
 * logical W x H coordinates onto it, so drawing stays sharp.
 */
export function prepareCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const dpr = window.devicePixelRatio || 1
  const cssWidth = canvas.clientWidth || w
  const pxW = Math.round(cssWidth * dpr)
  const pxH = Math.round(((cssWidth * h) / w) * dpr)
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW
    canvas.height = pxH
  }
  ctx.setTransform(pxW / w, 0, 0, pxH / h, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

/** Converts a pointer event position into the game's logical coordinates. */
export function toCanvasPoint(e: { clientX: number; clientY: number }, canvas: HTMLCanvasElement, w: number, h: number) {
  const rect = canvas.getBoundingClientRect()
  return {
    x: ((e.clientX - rect.left) / rect.width) * w,
    y: ((e.clientY - rect.top) / rect.height) * h,
  }
}

const resolutionListeners = new Set<() => void>()
let stopWatchingResolution: (() => void) | undefined

function subscribeToResolution(listener: () => void) {
  resolutionListeners.add(listener)
  if (!stopWatchingResolution) {
    let pixelRatio = window.devicePixelRatio
    let query = window.matchMedia(`(resolution: ${pixelRatio}dppx)`)
    function checkResolution() {
      const nextRatio = window.devicePixelRatio
      if (nextRatio === pixelRatio) return
      query.removeEventListener('change', checkResolution)
      pixelRatio = nextRatio
      query = window.matchMedia(`(resolution: ${pixelRatio}dppx)`)
      query.addEventListener('change', checkResolution)
      resolutionListeners.forEach((redraw) => redraw())
    }
    query.addEventListener('change', checkResolution)
    // Some scale changes update devicePixelRatio before the browser delivers a
    // resize or media-query event. Share one probe across all mounted canvases.
    // Cheap check, but skipped entirely while the tab is hidden.
    const timer = window.setInterval(() => {
      if (!document.hidden) checkResolution()
    }, 250)
    stopWatchingResolution = () => {
      window.clearInterval(timer)
      query.removeEventListener('change', checkResolution)
    }
  }
  return () => {
    resolutionListeners.delete(listener)
    if (resolutionListeners.size === 0) {
      stopWatchingResolution?.()
      stopWatchingResolution = undefined
    }
  }
}

/** Redraws when the canvas changes CSS size or the display pixel ratio changes. */
export function useRedrawOnResize(canvasRef: RefObject<HTMLCanvasElement>, redraw: () => void) {
  const redrawRef = useRef(redraw)
  redrawRef.current = redraw
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const redrawCanvas = () => redrawRef.current()
    const observer = new ResizeObserver(redrawCanvas)
    observer.observe(canvas)
    const unsubscribe = subscribeToResolution(redrawCanvas)
    redrawCanvas()
    return () => {
      observer.disconnect()
      unsubscribe()
    }
  }, [canvasRef])
}

/** requestAnimationFrame loop that runs only while `running` is true; dt is clamped. */
export function useAnimationLoop(step: (dt: number, now: number) => void, running: boolean) {
  const stepRef = useRef(step)
  stepRef.current = step
  useEffect(() => {
    if (!running) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(50, now - last) // a slow frame can't teleport things
      last = now
      stepRef.current(dt, now)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running])
}

/** Calls `onHidden` when the browser tab is hidden (used to auto-pause). */
export function usePauseWhenHidden(onHidden: () => void) {
  const ref = useRef(onHidden)
  ref.current = onHidden
  useEffect(() => {
    const handler = () => {
      if (document.hidden) ref.current()
    }
    document.addEventListener('visibilitychange', handler)
    return () => document.removeEventListener('visibilitychange', handler)
  }, [])
}

export function makeFlakes(count: number, w: number, h: number) {
  return Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 0.8 + Math.random() * 2,
    vy: 0.015 + Math.random() * 0.03,
  }))
}

export type Flake = ReturnType<typeof makeFlakes>[number]

export function moveFlakes(flakes: Flake[], dt: number, w: number, h: number) {
  for (const f of flakes) {
    f.y += f.vy * dt
    if (f.y > h) {
      f.y = -4
      f.x = Math.random() * w
    }
  }
}

export function drawNightSky(ctx: CanvasRenderingContext2D, w: number, h: number, flakes: Flake[]) {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#0b1d3a')
  sky.addColorStop(1, '#1e3a5f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  for (const f of flakes) {
    ctx.beginPath()
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
    ctx.fill()
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

export const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'
export const UI_FONT = 'system-ui, "Segoe UI", sans-serif'

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// ---------------------------------------------------------------- layout

/** Page frame shared by all games: title, links back, game area and side panel. */
export function GameShell({
  emoji,
  title,
  subtitle,
  aside,
  asideLabel = 'How to play',
  rank,
  children,
}: {
  emoji: string
  title: string
  subtitle: string
  aside?: ReactNode
  asideLabel?: string
  /** Game board for the Top 3 panel (e.g. 'sleighRun', 'giftStack'). */
  rank?: { board: string; label?: string }
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const helpRef = useRef<HTMLElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const playRef = useRef<HTMLDivElement>(null)
  const broughtIntoView = useRef(false)

  // Tell the CSS how tall the visible work area is, so game boards can size
  // themselves to fit one screen instead of running off the bottom.
  useEffect(() => {
    const root = rootRef.current
    const scroller = root?.closest('main')
    if (!root || !scroller) return
    const update = () => {
      root.style.setProperty('--holiday-play-h', `${Math.max(320, scroller.clientHeight - 48)}px`)
      // Big screens: the title joins the side column and the board takes the full height (see holiday.css).
      root.toggleAttribute('data-wide', scroller.clientWidth >= 1500 && scroller.clientHeight >= 620)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])

  useEffect(() => { broughtIntoView.current = false }, [pathname])

  // The first time someone starts playing, scroll so the whole game area is on
  // screen (only if part of it is hidden below the fold). Once per visit.
  function bringGameIntoView(target: EventTarget) {
    const play = playRef.current
    const scroller = rootRef.current?.closest('main')
    const stage = play?.querySelector('canvas')?.parentElement
    if (broughtIntoView.current || !play || !scroller || !stage?.contains(target as Node)) return
    broughtIntoView.current = true
    const area = play.getBoundingClientRect()
    const view = scroller.getBoundingClientRect()
    if (area.bottom <= view.bottom || area.top <= view.top) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollBy({ top: Math.min(area.top - view.top - 8, area.bottom - view.bottom + 8), behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  function showHelp() {
    helpRef.current?.focus({ preventScroll: true })
    helpRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div ref={rootRef} className="holiday-game mx-auto max-w-[1280px]" data-game={pathname.split('/').filter(Boolean).pop()}>
      <header className="holiday-game-hero">
        <div className="holiday-game-title">
          <span className="holiday-game-icon" aria-hidden="true">{emoji}</span>
          <div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
        </div>
        <nav className="holiday-game-nav" aria-label="Game navigation">
          <Link
            to={HOLIDAY_HOME_PATH}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
          >
            <LayoutGrid className="h-4 w-4" /> All games
          </Link>
          {aside && <button type="button" onClick={showHelp}><CircleHelp size={16} aria-hidden="true" /> {asideLabel}</button>}
        </nav>
      </header>
      <div className="holiday-game-layout">
        <div
          ref={playRef}
          className="min-w-0"
          onPointerUpCapture={(e) => bringGameIntoView(e.target)}
          onKeyDownCapture={(e) => { if (e.key === ' ' || e.key === 'Enter') bringGameIntoView(e.target) }}
        >
          {children}
        </div>
        {(aside || rank) && (
          <aside ref={helpRef} tabIndex={-1} className="holiday-game-help space-y-4 rounded-xl border border-neutral-e bg-white p-4 text-sm">
            {rank && <TopThree board={rank.board} label={rank.label} />}
            {aside}
          </aside>
        )}
      </div>
    </div>
  )
}

export function HudBar({ children }: { children: ReactNode }) {
  return (
    <div className="holiday-hud mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-neutral-e bg-white px-3 py-2 text-sm sm:px-4">
      {children}
    </div>
  )
}

function useGameButton(onActivate: () => void) {
  const activeTouch = useRef<number | null>(null)
  return {
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerType === 'touch') activeTouch.current = event.pointerId
    },
    onPointerCancel() {
      activeTouch.current = null
    },
    onPointerUp(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerType !== 'touch' || activeTouch.current !== event.pointerId) return
      activeTouch.current = null
      if (event.currentTarget.contains(document.elementFromPoint(event.clientX, event.clientY))) onActivate()
    },
    onClick(event: MouseEvent<HTMLButtonElement>) {
      // A game's last touch can produce a click on the result card it just opened.
      // Accept touches only when they both start and end on this button.
      const click = event.nativeEvent as globalThis.MouseEvent & {
        pointerType?: string
        sourceCapabilities?: { firesTouchEvents?: boolean }
      }
      if (click.pointerType !== 'touch' && !click.sourceCapabilities?.firesTouchEvents) onActivate()
    },
  }
}

export function PauseButton({ onPause }: { onPause: () => void }) {
  const handlers = useGameButton(onPause)
  return (
    <button
      type="button"
      {...handlers}
      className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1 text-neutral-b hover:bg-neutral-g"
      title="Pause (Esc)"
    >
      <Pause className="h-4 w-4" /> Pause
    </button>
  )
}

/** Shares a grid cell with the board so the stage can grow to fit the card. */
export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="z-10 col-start-1 row-start-1 flex min-w-0 items-center justify-center bg-slate-900/40 p-3 sm:p-4">
      <div className="holiday-round-card w-full max-w-sm rounded-2xl bg-white p-4 text-center shadow-xl sm:p-6">{children}</div>
    </div>
  )
}

export function PrimaryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  const handlers = useGameButton(onClick)
  return (
    <button
      type="button"
      {...handlers}
      className="inline-flex items-center gap-2 rounded-lg bg-primary-a px-5 py-2 text-sm font-semibold text-white hover:opacity-90"
    >
      {children}
    </button>
  )
}

export function SecondaryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-lg border border-neutral-e px-4 py-2 text-sm font-medium text-neutral-b hover:bg-neutral-g"
    >
      {children}
    </button>
  )
}

export function AllGameLink() {
  return (
    <Link
      to={HOLIDAY_HOME_PATH}
      className="holiday-result-home inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-e px-4 py-2 text-sm font-medium text-neutral-b hover:bg-neutral-g"
    >
      <LayoutGrid size={16} aria-hidden="true" /> All games
    </Link>
  )
}

export function GameResultActions({
  onReplay,
  replayLabel = 'Play again',
  rankBoard,
  children,
}: {
  onReplay: () => void
  replayLabel?: string
  /** Ranked board: shows the player's rank above the buttons. */
  rankBoard?: string
  children?: ReactNode
}) {
  return (
    <>
    {rankBoard && <RankLine board={rankBoard} />}
    <div className="holiday-result-actions mt-4 flex flex-wrap justify-center gap-2">
      <PrimaryButton onClick={onReplay}><RotateCcw size={16} aria-hidden="true" /> {replayLabel}</PrimaryButton>
      <AllGameLink />
      {children}
    </div>
    </>
  )
}

export function HowTo({ items }: { items: ReactNode[] }) {
  return (
    <div>
      <h3 className="font-bold text-neutral-a">How to play</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-b">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

export function BestNote({ text, ranked = true }: { text: string; ranked?: boolean }) {
  return <p className="text-xs text-neutral-c">{text}{ranked && " A new best also counts for the Top 3."}</p>
}
