import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Play } from 'lucide-react'
import {
  AllGameLink, BestNote, GameResultActions, GameShell, HowTo, HudBar, Overlay, PauseButton, PrimaryButton,
  prepareCanvas, readBest, saveBestIfBetter, toCanvasPoint, useAnimationLoop, usePauseWhenHidden, useRedrawOnResize,
} from '../shared'

// One timed round on a portrait canvas: start, pause, result, best score and Top 3.
// A game supplies its rules (create / step / draw / input) and nothing else.

export const BOARD_W = 480
export const BOARD_H = 600

export type Point = { x: number; y: number }
export type RoundState = { over: boolean; score: number }

type CanvasGameProps<G extends RoundState> = {
  board: string
  title: string
  emoji: string
  subtitle: string
  /** Spoken description of the game area. */
  label: string
  howTo: ReactNode[]
  intro: { title: string; text: string }
  create: () => G
  step: (game: G, dt: number) => void
  draw: (ctx: CanvasRenderingContext2D, game: G) => void
  onPointer?: (game: G, type: 'down' | 'move' | 'up', point: Point) => void
  /** Returns true when the key belongs to the game. */
  onKey?: (game: G, key: string, down: boolean, repeat: boolean) => boolean
  /** Lets go of anything held: called on pause, blur and a lost pointer. */
  onRelease?: (game: G) => void
  /** Middle of the score bar, e.g. the time left. */
  status: (game: G) => string
  summary: (game: G) => string
  controls?: ReactNode
}

export default function CanvasGame<G extends RoundState>(props: CanvasGameProps<G>) {
  const { board, title, create } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<G>()
  if (!gameRef.current) gameRef.current = create()
  const propsRef = useRef(props)
  propsRef.current = props

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>('ready')
  const phaseRef = useRef(phase)
  const [hud, setHud] = useState(() => ({ score: 0, status: props.status(gameRef.current!) }))
  const [best, setBest] = useState(() => readBest(board) ?? 0)
  const [result, setResult] = useState({ newBest: false, summary: '' })

  const go = useCallback((next: typeof phase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const render = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas && prepareCanvas(canvas, BOARD_W, BOARD_H)
    if (ctx) propsRef.current.draw(ctx, gameRef.current!)
  }, [])
  useRedrawOnResize(canvasRef, render)

  useAnimationLoop((dt) => {
    if (phaseRef.current !== 'playing') return
    const game = gameRef.current!
    props.step(game, dt)
    render()
    const status = props.status(game)
    setHud((old) => (old.score === game.score && old.status === status ? old : { score: game.score, status }))
    if (game.over) {
      const newBest = game.score > 0 && saveBestIfBetter(board, game.score)
      if (newBest) setBest(game.score)
      setResult({ newBest, summary: props.summary(game) })
      go('over')
    }
  }, phase === 'playing')

  const start = useCallback(() => {
    gameRef.current = create()
    setHud({ score: 0, status: propsRef.current.status(gameRef.current) })
    go('playing')
    stageRef.current?.focus()
  }, [create, go])

  const release = useCallback(() => propsRef.current.onRelease?.(gameRef.current!), [])

  const pause = useCallback(() => {
    if (phaseRef.current !== 'playing') return
    release()
    go('paused')
  }, [go, release])

  const resume = useCallback(() => {
    if (phaseRef.current !== 'paused') return
    go('playing')
    stageRef.current?.focus()
  }, [go])
  usePauseWhenHidden(pause)

  useEffect(() => {
    window.addEventListener('blur', release)
    return () => window.removeEventListener('blur', release)
  }, [release])

  function pointer(event: PointerEvent<HTMLCanvasElement>, type: 'down' | 'move' | 'up') {
    if (phaseRef.current !== 'playing') return
    if (type === 'down') event.currentTarget.setPointerCapture(event.pointerId)
    props.onPointer?.(gameRef.current!, type, toCanvasPoint(event, event.currentTarget, BOARD_W, BOARD_H))
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Escape') {
      event.preventDefault()
      if (phaseRef.current === 'playing') pause()
      else resume()
    } else if (phaseRef.current === 'playing') {
      if (props.onKey?.(gameRef.current!, event.key, true, event.repeat)) event.preventDefault()
    } else if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      event.preventDefault()
      if (phaseRef.current === 'paused') resume()
      else start()
    }
  }

  return (
    <GameShell
      emoji={props.emoji}
      title={title}
      subtitle={props.subtitle}
      rank={{ board }}
      aside={
        <>
          <HowTo items={props.howTo} />
          <BestNote text={`Best: ${best.toLocaleString()} points.`} />
        </>
      }
    >
      <div className="canvas-game-panel">
        <HudBar>
          <span className="font-semibold text-neutral-a">
            Score <span className="ml-1 tabular-nums text-primary-a">{hud.score.toLocaleString()}</span>
          </span>
          <span className="tabular-nums text-neutral-b">{hud.status}</span>
          <span className="flex items-center gap-1">
            {props.controls}
            {phase === 'playing' ? <PauseButton onPause={pause} /> : <span className="text-xs text-neutral-c">🏆 Best {best.toLocaleString()}</span>}
          </span>
        </HudBar>
        <div
          ref={stageRef}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onKeyUp={(event) => {
            if (phaseRef.current === 'playing') props.onKey?.(gameRef.current!, event.key, false, false)
          }}
          onBlur={release}
          className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl border border-neutral-e bg-[#0b1d3a] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-a/40"
          aria-label={props.label}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={(event) => pointer(event, 'down')}
            onPointerMove={(event) => pointer(event, 'move')}
            onPointerUp={(event) => pointer(event, 'up')}
            onPointerCancel={release}
            className="col-start-1 row-start-1 block h-auto w-full touch-none select-none self-center"
            style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
          />
          {phase === 'ready' && (
            <Overlay>
              <p className="text-3xl" aria-hidden="true">{props.emoji}</p>
              <h2 className="mt-2 text-lg font-bold text-neutral-a">{props.intro.title}</h2>
              <p className="mt-1 text-sm text-neutral-c">{props.intro.text}</p>
              <div className="mt-4"><PrimaryButton onClick={start}><Play className="h-4 w-4" /> Start</PrimaryButton></div>
            </Overlay>
          )}
          {phase === 'paused' && (
            <Overlay>
              <h2 className="text-lg font-bold text-neutral-a">Paused</h2>
              <p className="mt-1 text-sm text-neutral-c">Your round is waiting for you.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <PrimaryButton onClick={resume}><Play className="h-4 w-4" /> Resume</PrimaryButton>
                <AllGameLink />
              </div>
            </Overlay>
          )}
          {phase === 'over' && (
            <Overlay>
              <p className="text-3xl" aria-hidden="true">{result.newBest ? '🏆' : '🎄'}</p>
              <h2 className="mt-1 text-lg font-bold text-neutral-a">{result.newBest ? 'New best score!' : 'Round complete'}</h2>
              <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{hud.score.toLocaleString()}</p>
              <p className="text-xs text-neutral-c">{result.summary}</p>
              <GameResultActions onReplay={start} rankBoard={board} />
            </Overlay>
          )}
        </div>
      </div>
    </GameShell>
  )
}

/** Short floating text such as "+100", shared by the canvas games. */
export type Popup = Point & { text: string; color: string; life: number }

export function movePopups(popups: Popup[], dt: number): Popup[] {
  for (const popup of popups) {
    popup.life -= dt
    popup.y -= dt * 0.035
  }
  return popups.filter((popup) => popup.life > 0)
}

export function drawPopups(ctx: CanvasRenderingContext2D, popups: Popup[]) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = '800 20px system-ui, "Segoe UI", sans-serif'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#10182fcc'
  for (const popup of popups) {
    ctx.globalAlpha = Math.min(1, popup.life / 300)
    ctx.strokeText(popup.text, popup.x, popup.y)
    ctx.fillStyle = popup.color
    ctx.fillText(popup.text, popup.x, popup.y)
  }
  ctx.globalAlpha = 1
}
