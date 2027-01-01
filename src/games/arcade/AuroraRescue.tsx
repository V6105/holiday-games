import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CircleStop, Fuel, Plane, Play, Timer } from 'lucide-react'
import {
  AllGameLink, BestNote, GameResultActions, GameShell, HowTo, Overlay, PauseButton, PrimaryButton, formatClock,
  prepareCanvas, readBest, saveBestIfBetter, toCanvasPoint, useAnimationLoop, usePauseWhenHidden, useRedrawOnResize,
} from '../shared'
import {
  FLIGHT_DURATION, FLIGHT_HEIGHT, FLIGHT_WIDTH, RESCUE_SITES, advanceFlight, flightScore, landingBonus,
  newFlight, rescuedCount, steerToward, type Flight, type Point,
} from './auroraRescueEngine'
import { createFlightPainter } from './auroraRescuePaint'
import './aurora-rescue.css'

const GAME_ID = 'auroraRescue'
const W = FLIGHT_WIDTH
const H = FLIGHT_HEIGHT
type Status = 'ready' | 'playing' | 'paused' | 'over'
type Control = 'left' | 'up' | 'down' | 'right' | 'brake'

const controls = [
  { id: 'left', label: 'Left', Icon: ArrowLeft },
  { id: 'up', label: 'Up', Icon: ArrowUp },
  { id: 'down', label: 'Down', Icon: ArrowDown },
  { id: 'right', label: 'Right', Icon: ArrowRight },
  { id: 'brake', label: 'Brake', Icon: CircleStop },
] as const

function keyControl(key: string): Control | undefined {
  switch (key.toLowerCase()) {
    case 'arrowleft': case 'a': return 'left'
    case 'arrowup': case 'w': return 'up'
    case 'arrowdown': case 's': return 'down'
    case 'arrowright': case 'd': return 'right'
    case ' ': return 'brake'
  }
}

function snapshot(flight: Flight) {
  return {
    seconds: Math.ceil((FLIGHT_DURATION - flight.elapsed) / 1000),
    fuel: Math.ceil(flight.fuel),
    rescued: flight.rescued,
    contact: flight.contact,
  }
}

export default function AuroraRescue() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const arena = useRef<HTMLDivElement>(null)
  const [painter] = useState(createFlightPainter)
  const flight = useRef(newFlight())
  const [status, setStatus] = useState<Status>('ready')
  const statusRef = useRef<Status>('ready')
  const [hud, setHud] = useState(() => snapshot(flight.current))
  const [best, setBest] = useState(() => readBest(GAME_ID) ?? 0)
  const [record, setRecord] = useState(false)
  const keys = useRef(new Map<string, Control>())
  const pointers = useRef(new Map<number, Control>())
  const drag = useRef<{ id: number; target: Point } | null>(null)
  const lastFrame = useRef(0)

  const render = useCallback(() => {
    const ctx = canvas.current && prepareCanvas(canvas.current, W, H)
    if (ctx) painter(ctx, flight.current)
  }, [painter])
  useRedrawOnResize(canvas, render)

  function release() {
    keys.current.clear()
    pointers.current.clear()
    drag.current = null
  }

  const changeStatus = useCallback((next: Status) => {
    statusRef.current = next
    setStatus(next)
  }, [])

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    release()
    changeStatus('paused')
  }, [changeStatus])
  usePauseWhenHidden(pause)

  function start() {
    release()
    flight.current = newFlight()
    setHud(snapshot(flight.current))
    setRecord(false)
    lastFrame.current = performance.now()
    changeStatus('playing')
    render()
  }

  function resume() {
    if (statusRef.current !== 'paused') return
    lastFrame.current = performance.now()
    changeStatus('playing')
  }

  useEffect(() => {
    const panel = arena.current
    if (!panel || status !== 'playing') return
    if (panel.getBoundingClientRect().bottom > window.innerHeight) panel.scrollIntoView({ block: 'end' })
    panel.focus({ preventScroll: true })
  }, [status])

  useAnimationLoop((dt, now) => {
    if (statusRef.current !== 'playing') return
    const current = flight.current
    const pressed = new Set([...keys.current.values(), ...pointers.current.values()])
    const x = Number(pressed.has('right')) - Number(pressed.has('left'))
    const y = Number(pressed.has('down')) - Number(pressed.has('up'))
    const direction = drag.current && !x && !y ? steerToward(current.position, drag.current.target) : { x, y }
    // The clock follows game time (same capped step as the movement), so a slow
    // computer doesn't lose seconds the glider never got to fly.
    advanceFlight(current, { ...direction, brake: pressed.has('brake') }, dt)
    lastFrame.current = now
    render()
    const next = snapshot(current)
    setHud(previous => previous.seconds === next.seconds && previous.fuel === next.fuel &&
      previous.rescued === next.rescued && previous.contact === next.contact ? previous : next)
    if (!current.outcome) return
    release()
    const score = flightScore(current)
    if (score > 0 && saveBestIfBetter(GAME_ID, score)) {
      setBest(score)
      setRecord(true)
    }
    changeStatus('over')
  }, status === 'playing')

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !event.repeat) {
      event.preventDefault()
      if (statusRef.current === 'playing') pause()
      else resume()
      return
    }
    if (event.target !== event.currentTarget || statusRef.current !== 'playing') return
    const control = keyControl(event.key)
    if (!control) return
    event.preventDefault()
    keys.current.set(event.code, control)
  }

  function moveDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current.target = toCanvasPoint(event, event.currentTarget, W, H)
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (statusRef.current !== 'playing' || drag.current || event.button !== 0) return
    arena.current?.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, target: toCanvasPoint(event, event.currentTarget, W, H) }
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  const aboard = rescuedCount(flight.current)
  const current = flight.current
  const landed = current.outcome === 'landed'
  const contact = hud.contact === 'base' ? 'Landing…' : hud.contact !== null ? `Rescuing at ${RESCUE_SITES[hud.contact].name}…` : ''

  return (
    <GameShell emoji="🛩️" title="Aurora Rescue" subtitle="Fly through the northern lights, rescue four elves, and land before the storm."
      rank={{ board: 'auroraRescue' }}
      aside={<>
        <HowTo items={[
          'Steer with the arrow keys, WASD, the direction buttons, or by pressing and dragging on the map.',
          'Slow down inside a gold beacon ring until its progress circle fills. Space or Brake slows the glider.',
          'Return to the green base ring with at least one elf aboard. Brake in the ring to land.',
          'You have 90 seconds and limited fuel. Each elf delivered is worth 500 points, with bonuses for a smooth landing and spare fuel.',
        ]} />
        <BestNote text={`Best rescue score: ${best.toLocaleString()}.`} />
      </>}
    >
      <div className="aurora-layout">
        <div className="aurora-dashboard">
          <dl className="aurora-gauges" aria-label="Flight instruments">
            <div><dt><Timer size={15} aria-hidden="true" /> Time left</dt><dd role="timer" data-low={hud.seconds < 15}>{formatClock(hud.seconds)}</dd></div>
            <div><dt><Fuel size={15} aria-hidden="true" /> Fuel</dt><dd data-low={hud.fuel < 20}>{hud.fuel}%</dd></div>
          </dl>
          <section aria-labelledby="rescue-beacons">
            <h2 id="rescue-beacons">Rescued <span>{aboard} / {RESCUE_SITES.length}</span></h2>
            <ol className="aurora-beacons">
              {RESCUE_SITES.map(({ name }, index) => {
                const pickedUp = Boolean(hud.rescued & (1 << index))
                return <li key={name} data-rescued={pickedUp}>
                  <span aria-hidden="true">{pickedUp ? <Check size={15} /> : index + 1}</span>
                  <span>{name}</span>
                  {pickedUp && <span className="sr-only">Rescued</span>}
                </li>
              })}
            </ol>
          </section>
          <p className="aurora-contact" role="status">{contact || (aboard > 0 ? 'Base camp is ready for your return.' : 'Fly to a gold rescue beacon.')}</p>
        </div>
        <div className="aurora-cabinet" ref={arena} tabIndex={0}
          aria-label="Rescue glider. Use arrows or WASD to steer and Space to brake."
          onKeyDown={keyDown} onKeyUp={event => keys.current.delete(event.code)}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) release() }}>
          <div className="aurora-map">
            <canvas ref={canvas} style={{ aspectRatio: `${W} / ${H}` }} data-flying={status === 'playing'} aria-hidden="true"
              onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
              onPointerCancel={endDrag} onLostPointerCapture={endDrag} />
            {status === 'ready' && <Overlay>
              <Plane className="mx-auto text-emerald-700" size={30} aria-hidden="true" />
              <h2 className="mt-2 text-lg font-bold">Ready for takeoff?</h2>
              <p className="mt-1 text-sm text-neutral-c">Follow the beacons through the aurora. Every elf you bring home counts.</p>
              <div className="mt-4"><PrimaryButton onClick={start}><Play size={16} aria-hidden="true" /> Start flight</PrimaryButton></div>
            </Overlay>}
            {status === 'paused' && <Overlay>
              <h2 className="text-lg font-bold">Paused</h2>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <PrimaryButton onClick={resume}><Play size={16} aria-hidden="true" /> Resume</PrimaryButton>
                <AllGameLink />
              </div>
            </Overlay>}
            {status === 'over' && <Overlay>
              <h2 className="text-lg font-bold">{landed ? (record ? 'New rescue record!' : 'Safe landing!') : current.outcome === 'fuel' ? 'Out of fuel' : 'The storm closed in'}</h2>
              <p className="mt-1 text-3xl font-extrabold tabular-nums text-primary-a">{flightScore(current).toLocaleString()} pts</p>
              <p className="mt-1 text-sm text-neutral-c">{landed
                ? `${aboard} delivered · ${landingBonus(current)} landing bonus · ${Math.round(current.fuel * 2)} fuel bonus`
                : `${aboard} aboard · land at base to bank your score`}</p>
              <GameResultActions onReplay={start} rankBoard="auroraRescue" />
            </Overlay>}
          </div>
          {status === 'playing' && <div className="aurora-controls" aria-label="Flight controls">
            {controls.map(({ id, label, Icon }) => (
              <button key={id} type="button" className="aurora-control" data-brake={id === 'brake'} aria-label={label}
                onPointerDown={event => {
                  if (event.button !== 0) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  pointers.current.set(event.pointerId, id)
                }}
                onPointerUp={event => pointers.current.delete(event.pointerId)}
                onPointerCancel={event => pointers.current.delete(event.pointerId)}
                onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
                onKeyDown={event => {
                  if (event.key !== ' ' && event.key !== 'Enter') return
                  event.preventDefault()
                  keys.current.set(event.code, id)
                }}
                onBlur={() => {
                  keys.current.delete('Space')
                  keys.current.delete('Enter')
                }}>
                <Icon size={17} aria-hidden="true" /><span>{label}</span>
              </button>
            ))}
            <PauseButton onPause={() => { pause(); arena.current?.focus() }} />
          </div>}
        </div>
      </div>
    </GameShell>
  )
}
