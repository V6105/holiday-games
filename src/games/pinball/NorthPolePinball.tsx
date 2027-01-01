import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDownLeft, ArrowDownRight, Play, Rocket, Trophy } from 'lucide-react'
import {
  AllGameLink, BestNote, GameResultActions, GameShell, HowTo, Overlay, PauseButton, PrimaryButton,
  prepareCanvas, readBest, saveBestIfBetter, useAnimationLoop, usePauseWhenHidden, useRedrawOnResize,
} from '../shared'
import {
  ALL_TARGETS, TABLE_HEIGHT, TABLE_WIDTH, TARGETS, advanceTable, launchBall, newTable,
  type FlipperInput, type FlipperSide, type PinballTable,
} from './physics'
import { createTablePainter } from './paint'
import './pinball.css'

const GAME_ID = 'northPolePinball'
type Status = 'ready' | 'playing' | 'paused' | 'over'

function snapshot(table: PinballTable) {
  return {
    phase: table.phase,
    score: table.score,
    ballsLeft: table.ballsLeft,
    ballCount: table.balls.length,
    targetMask: table.targetMask,
    multiplier: table.multiplier,
  }
}

function keySide(key: string): FlipperSide | undefined {
  switch (key.toLowerCase()) {
    case 'arrowleft':
    case 'a': return 'left'
    case 'arrowright':
    case 'd': return 'right'
    default: return undefined
  }
}

export default function NorthPolePinball() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const [table] = useState(() => ({ current: newTable() }))
  const [draw] = useState(createTablePainter)
  const keyboard = useRef<FlipperInput>({ left: false, right: false })
  const pointers = useRef<Partial<Record<FlipperSide, number>>>({})
  const statusRef = useRef<Status>('ready')
  const [status, setStatus] = useState<Status>('ready')
  const [hud, setHud] = useState(() => snapshot(table.current))
  const [best, setBest] = useState(() => readBest(GAME_ID) ?? 0)
  const [newBest, setNewBest] = useState(false)
  const bestBefore = useRef(best) // the best when this round started

  const render = useCallback(() => {
    const ctx = canvas.current && prepareCanvas(canvas.current, TABLE_WIDTH, TABLE_HEIGHT)
    if (ctx) draw(ctx, table.current)
  }, [draw, table])
  useRedrawOnResize(canvas, render)

  const release = useCallback(() => {
    keyboard.current = { left: false, right: false }
    pointers.current = {}
  }, [])

  const changeStatus = useCallback((value: Status) => {
    statusRef.current = value
    setStatus(value)
  }, [])

  // A good round can last many minutes, so the points count as they are earned (after
  // each ball, on pause and on leaving) and not only once the last ball is gone.
  const bankScore = useCallback(() => {
    const { score } = table.current
    if (score > 0 && saveBestIfBetter(GAME_ID, score)) setBest(score)
  }, [table])
  useEffect(() => {
    window.addEventListener('pagehide', bankScore)
    return () => {
      window.removeEventListener('pagehide', bankScore)
      bankScore()
    }
  }, [bankScore])

  const focusTable = useCallback(() => {
    const playfield = controls.current
    if (!playfield) return
    const frame = playfield.getBoundingClientRect()
    const viewport = playfield.closest('main')?.getBoundingClientRect()
    if (viewport && (frame.top < viewport.top || frame.bottom > viewport.bottom)) {
      playfield.scrollIntoView({ block: frame.bottom > viewport.bottom ? 'end' : 'start' })
    }
    playfield.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (status === 'playing') focusTable()
  }, [focusTable, status])

  useAnimationLoop((dt) => {
    if (statusRef.current !== 'playing') return
    const current = table.current
    const { ballsLeft } = current
    advanceTable(current, dt, {
      left: keyboard.current.left || pointers.current.left !== undefined,
      right: keyboard.current.right || pointers.current.right !== undefined,
    })
    render()
    const next = snapshot(current)
    setHud((previous) => (
      previous.phase === next.phase && previous.score === next.score &&
      previous.ballsLeft === next.ballsLeft && previous.ballCount === next.ballCount &&
      previous.targetMask === next.targetMask && previous.multiplier === next.multiplier
        ? previous : next
    ))
    if (current.ballsLeft !== ballsLeft) bankScore()
    if (current.phase === 'over') {
      setNewBest(current.score > bestBefore.current)
      changeStatus('over')
      release()
    }
  }, status === 'playing' && hud.phase === 'live')

  function start() {
    bestBefore.current = readBest(GAME_ID) ?? 0
    table.current = newTable()
    setHud(snapshot(table.current))
    setNewBest(false)
    release()
    changeStatus('playing')
    render()
  }

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    changeStatus('paused')
    release()
    bankScore()
  }, [bankScore, changeStatus, release])
  usePauseWhenHidden(pause)

  function resume() {
    if (statusRef.current !== 'paused') return
    changeStatus('playing')
  }

  function launch() {
    if (statusRef.current !== 'playing' || table.current.phase !== 'serve') return
    launchBall(table.current)
    setHud(snapshot(table.current))
    render()
    focusTable()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const side = keySide(event.key)
    if (statusRef.current === 'playing' && side) {
      event.preventDefault()
      keyboard.current[side] = true
      return
    }
    if (event.target !== event.currentTarget || event.repeat) return
    if (event.key === 'Escape' || event.key.toLowerCase() === 'p') {
      event.preventDefault()
      if (statusRef.current === 'playing') pause()
      else resume()
    }
    if (event.key === ' ' && statusRef.current === 'playing') {
      event.preventDefault()
      launch()
    }
  }

  function holdFlipper(side: FlipperSide, event: PointerEvent<HTMLButtonElement>) {
    if (statusRef.current !== 'playing' || table.current.phase !== 'live' || event.button !== 0) return
    pointers.current[side] = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function releaseFlipper(side: FlipperSide, id: number) {
    if (pointers.current[side] === id) delete pointers.current[side]
  }

  const flippersReady = status === 'playing' && hud.phase === 'live'

  // When the ball drains the flipper buttons become disabled, and a disabled button
  // may never receive the release event. Drop any held flipper so it can't stay up
  // for the next ball.
  useEffect(() => {
    if (flippersReady) return
    pointers.current = {}
    keyboard.current = { left: false, right: false }
  }, [flippersReady])
  const multiball = hud.ballCount > 1
  const serving = status === 'playing' && hud.phase === 'serve'

  function flipperButton(side: FlipperSide) {
    const Icon = side === 'left' ? ArrowDownLeft : ArrowDownRight
    return (
      <button
        type="button"
        className="pinball-flipper"
        disabled={!flippersReady}
        aria-label={side === 'left' ? 'Left flipper' : 'Right flipper'}
        onPointerDown={(event) => holdFlipper(side, event)}
        onPointerUp={(event) => releaseFlipper(side, event.pointerId)}
        onPointerCancel={(event) => releaseFlipper(side, event.pointerId)}
        onLostPointerCapture={(event) => releaseFlipper(side, event.pointerId)}
        onKeyDown={(event) => {
          if (event.key !== ' ' && event.key !== 'Enter') return
          event.preventDefault()
          keyboard.current[side] = true
        }}
        onKeyUp={(event) => {
          if (event.key === ' ' || event.key === 'Enter') keyboard.current[side] = false
        }}
        onBlur={() => { keyboard.current[side] = false }}
      >
        <Icon size={22} aria-hidden="true" />
        <span>{side === 'left' ? 'Left' : 'Right'}</span>
      </button>
    )
  }

  return (
    <GameShell
      emoji="🕹️"
      title="North Pole Pinball"
      subtitle="Keep the ball alive, build your combo, and light all three holiday targets to start multiball."
      rank={{ board: 'northPolePinball' }}
      aside={
        <>
          <HowTo items={[
            <>Tap <b>Launch ball</b> or press <b>Space</b>. You have three balls.</>,
            <>Hold <b>Left</b> or <b>Right</b> to raise a flipper. On a keyboard, use <b>← / →</b> or <b>A / D</b>.</>,
            <>Hit targets in quick succession for up to a <b>×5</b> multiplier.</>,
            <>Light the Star, Bell, and Gift with one ball to launch two extra balls and earn <b>750</b> bonus points.</>,
            <>Tap <b>Pause</b> or press <b>Esc</b> to take a break.</>,
            <>Your score is saved after every ball, and when you pause or leave.</>,
          ]} />
          <BestNote text={`Best score: ${best.toLocaleString()}.`} />
        </>
      }
    >
      <div className="pinball-machine">
        <div className="pinball-dashboard">
          <dl className="pinball-scoreboard" aria-label="Pinball scores">
            <div className="pinball-score"><dt>Score</dt><dd>{hud.score.toLocaleString()}</dd></div>
            <div><dt>Balls</dt><dd>{hud.ballsLeft}</dd></div>
            <div><dt>Combo</dt><dd>×{hud.multiplier}</dd></div>
            <div><dt>Best</dt><dd>{best.toLocaleString()}</dd></div>
          </dl>
          <div className="pinball-targetbar" aria-label="Multiball targets">
            {TARGETS.map((target, index) => {
              const lit = Boolean(hud.targetMask & (1 << index))
              return (
                <span key={target.title} data-lit={lit} aria-label={`${target.title} ${lit ? 'lit' : 'unlit'}`}>
                  <span aria-hidden="true">{target.glyph}</span> {target.title}
                </span>
              )
            })}
            {hud.targetMask === ALL_TARGETS && <strong role="status">{multiball ? 'Multiball!' : 'Multiball earned'}</strong>}
          </div>
          {serving && <div className="pinball-serve-pause"><PauseButton onPause={() => { pause(); controls.current?.focus() }} /></div>}
        </div>
        <div
          className="pinball-play"
          data-playing={status === 'playing'}
          ref={controls}
          tabIndex={0}
          aria-label="Pinball table. Space launches, left and right arrows control the flippers."
          onKeyDown={onKeyDown}
          onKeyUp={(event) => {
            const side = keySide(event.key)
            if (side) keyboard.current[side] = false
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) release()
          }}
        >
          <div className="pinball-glass">
            <canvas
              ref={canvas}
              className="col-start-1 row-start-1 block h-auto w-full self-center"
              style={{ aspectRatio: `${TABLE_WIDTH} / ${TABLE_HEIGHT}` }}
              aria-hidden="true"
            />
            {status === 'ready' && (
              <Overlay>
                <p className="text-3xl" aria-hidden="true">🕹️</p>
                <h2 className="mt-2 text-lg font-bold text-neutral-a">Light up the table</h2>
                <p className="mt-1 text-sm text-neutral-c">Three balls. Light all three targets to unlock multiball.</p>
                <div className="mt-4"><PrimaryButton onClick={start}><Play size={17} /> Start</PrimaryButton></div>
              </Overlay>
            )}
            {status === 'paused' && (
              <Overlay>
                <h2 className="text-lg font-bold text-neutral-a">Paused</h2>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <PrimaryButton onClick={resume}><Play size={17} /> Resume</PrimaryButton>
                  <AllGameLink />
                </div>
              </Overlay>
            )}
            {status === 'over' && (
              <Overlay>
                <Trophy className="mx-auto text-amber-600" size={32} aria-hidden="true" />
                <h2 className="mt-2 text-lg font-bold text-neutral-a">{newBest ? 'New best score!' : 'Game over'}</h2>
                <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{hud.score.toLocaleString()}</p>
                <p className="mt-1 text-sm text-neutral-c">Best {best.toLocaleString()}</p>
                <GameResultActions onReplay={start} rankBoard="northPolePinball" />
              </Overlay>
            )}
          </div>
          {status === 'playing' && (
            <div className="pinball-controlbar" aria-label="Pinball controls">
              {flipperButton('left')}
              <div className="pinball-launch-slot">
                {serving
                  ? <PrimaryButton onClick={launch}><Rocket size={17} aria-hidden="true" /> Launch ball</PrimaryButton>
                  : <PauseButton onPause={() => { pause(); controls.current?.focus() }} />}
              </div>
              {flipperButton('right')}
            </div>
          )}
        </div>
      </div>
    </GameShell>
  )
}
