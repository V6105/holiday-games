import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Flag, Play, Snowflake, Zap } from 'lucide-react'
import {
  AllGameLink, BestNote, GameResultActions, GameShell, HowTo, HudBar, Overlay, PauseButton, PrimaryButton,
  UI_FONT, bestKey, formatClock, prepareCanvas, saveBestIfBetter, useAnimationLoop, usePauseWhenHidden, useRedrawOnResize,
} from '../shared'
import GamePicker from '../GamePicker'
import {
  ENDURANCE_MINUTES, RALLY_H, RALLY_W, TRACKS, advanceEndurance, drive, enduranceStandings, ghostPosition,
  newEndurance, newRally, roadAt, validGhost, type Endurance, type EnduranceMinutes, type RallyGhost, type RallyState, type Track,
} from './rallyEngine'
import './winter-arcade.css'

const GAME_ID = 'reindeerRally'
const W = RALLY_W
const H = RALLY_H
type Status = 'ready' | 'playing' | 'paused' | 'over'
type Control = 'left' | 'right' | 'brake'
type Mode = 'sprint' | 'endurance'
type Result = { mode: 'sprint'; time: number; personalBest: boolean } | { mode: 'endurance'; position: number; laps: number; minutes: EnduranceMinutes }
const trackChoices = TRACKS.map((track, index) => ({
  value: index, label: track.name,
  detail: `${track.ice.length} ice sections · ${track.features.filter(feature => feature.kind === 'boost').length} boosts`,
}))

function time(ms: number) { return `${(ms / 1000).toFixed(2)} s` }

function ghostKey(track: Track) { return bestKey(`${GAME_ID}:ghost:${track.id}`) }

function readGhost(track: Track): RallyGhost | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ghostKey(track)) ?? 'null')
    return validGhost(value) ? value : null
  } catch {
    return null
  }
}

function route(ctx: CanvasRenderingContext2D, track: Track, from: number, to: number) {
  const count = Math.ceil((to - from) * track.points.length)
  ctx.beginPath()
  for (let i = 0; i <= count; i += 1) {
    const { x, y } = roadAt(track, from + (to - from) * i / count)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  if (from === 0 && to === 1) ctx.closePath()
}

function drawTrack(ctx: CanvasRenderingContext2D, track: Track) {
  const sky = ctx.createLinearGradient(0, 0, W, H)
  sky.addColorStop(0, track.sky[0])
  sky.addColorStop(.55, track.sky[1])
  sky.addColorStop(1, track.sky[2])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 145; i += 1) {
    const x = (i * 173) % W, y = (i * 73) % H
    ctx.fillStyle = i % 3 ? '#bbecf651' : '#bbecf695'
    ctx.beginPath();ctx.arc(x, y, 1 + i % 3 * .48, 0, Math.PI * 2);ctx.fill()
  }
  for (const [x, y, scale] of [[49,45,1],[50,320,1.1],[244,231,1.35],[275,265,.7],[430,405,.7],[554,93,1.2],[545,396,1.05],[356,227,.85]]) {
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale)
    ctx.fillStyle='#22574f';ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(-15,13);ctx.lineTo(15,13);ctx.closePath();ctx.fill()
    ctx.fillStyle='#ccefe980';ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(-7,-4);ctx.lineTo(6,-8);ctx.closePath();ctx.fill();ctx.restore()
  }
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  route(ctx, track, 0, 1)
  for (const [width, color] of [[94,'#bfeafb87'],[89,'#b0dcea'],[85,'#344f6a'],[78,'#243b54']] as const) {
    ctx.lineWidth = width;ctx.strokeStyle=color;ctx.stroke()
  }
  for (const [from, to] of track.ice) {
    route(ctx, track, from, to)
    ctx.lineWidth = 71;ctx.strokeStyle=track.iceColor;ctx.stroke()
  }
  route(ctx, track, 0, 1)
  ctx.lineWidth=2;ctx.setLineDash([8,12]);ctx.strokeStyle='#c0e3f390';ctx.stroke();ctx.setLineDash([])
  const start = roadAt(track, 0)
  ctx.save();ctx.translate(start.x,start.y);ctx.rotate(Math.atan2(-start.nx,start.ny))
  for(let row=0;row<10;row+=1)for(let col=0;col<2;col+=1){
    ctx.fillStyle=(row+col)%2?'#e7f8ff':'#172941';ctx.fillRect(col*5-5,row*7-35,5,7)
  }
  ctx.restore()
  ctx.textAlign='center';ctx.textBaseline='middle'
  for (const { at, lane, kind } of track.features) {
    const spot = roadAt(track, at, lane)
    ctx.save();ctx.translate(spot.x,spot.y);ctx.rotate(Math.atan2(-spot.nx,spot.ny))
    if (kind === 'boost') {
      ctx.strokeStyle='#8af6d2';ctx.lineWidth=4
      for(let x=-8;x<=8;x+=8){ctx.beginPath();ctx.moveTo(x-3,-7);ctx.lineTo(x+4,0);ctx.lineTo(x-3,7);ctx.stroke()}
    } else {
      ctx.fillStyle='#f1fcff';ctx.beginPath();ctx.ellipse(0,0,12,9,0,0,Math.PI*2);ctx.fill()
      ctx.strokeStyle='#87acc7';ctx.lineWidth=2;ctx.stroke()
    }
    ctx.restore()
  }
}

function sled(ctx: CanvasRenderingContext2D, point: ReturnType<typeof roadAt>, ghost: boolean, boost: boolean, color?: string) {
  ctx.save();ctx.translate(point.x,point.y);ctx.rotate(Math.atan2(-point.nx,point.ny));ctx.globalAlpha=ghost?.48:1
  ctx.lineCap='round';ctx.lineWidth=3;ctx.strokeStyle=ghost?'#91ffe8':'#ffda91'
  for(const y of [-8,8]){ctx.beginPath();ctx.moveTo(-12,y);ctx.lineTo(11,y);ctx.stroke()}
  ctx.fillStyle=color ?? (ghost?'#7be7ce':'#ef547c');ctx.beginPath();ctx.ellipse(0,0,13,7,0,0,Math.PI*2);ctx.fill()
  ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(5,0,4,4,0,0,Math.PI*2);ctx.fill()
  if(boost){ctx.fillStyle='#9ff8d4';ctx.beginPath();ctx.moveTo(-12,5);ctx.lineTo(-30,0);ctx.lineTo(-12,-5);ctx.fill()}
  ctx.restore()
}

function createRallyPainter() {
  let surface: HTMLCanvasElement | null = null
  let paintedTrack = ''
  return (ctx: CanvasRenderingContext2D, track: Track, race: RallyState, ghost: RallyGhost | null, endurance: Endurance | null) => {
    const { width, height } = ctx.canvas
    if (!surface || surface.width !== width || surface.height !== height || paintedTrack !== track.id) {
      surface = document.createElement('canvas')
      surface.width = width;surface.height = height;paintedTrack = track.id
      const bg = surface.getContext('2d')
      if (bg) { bg.scale(width / W, height / H);drawTrack(bg,track) }
    }
    ctx.drawImage(surface, 0, 0, W, H)
    const replay = endurance ? null : ghostPosition(ghost, race.time)
    if (replay) sled(ctx, roadAt(track, replay.progress, replay.lane), true, false)
    for (const bot of endurance?.bots ?? []) {
      sled(ctx, roadAt(track, bot.race.progress, bot.race.lane), false, bot.race.boostTimer > 0, bot.color)
    }
    sled(ctx, roadAt(track, race.progress, race.lane), false, race.boostTimer > 0)
    if (race.eventTimer) {
      ctx.save();ctx.globalAlpha = Math.min(1, race.eventTimer / 400)
      ctx.fillStyle = '#ecfff5';ctx.textAlign = 'center';ctx.font = `850 20px ${UI_FONT}`
      ctx.fillText(race.event, 305, 318);ctx.restore()
    }
  }
}

function mapControl(key: string): Control | undefined {
  switch (key.toLowerCase()) {
    case 'arrowleft': case 'a': return 'left'
    case 'arrowright': case 'd': return 'right'
    case ' ': case 'arrowdown': return 'brake'
    default: return undefined
  }
}

function stats(race: RallyState, endurance?: Endurance | null) {
  return {
    elapsed: Math.floor(race.time / 100), progress: Math.floor(race.progress * 100),
    boosts: race.boosts, ice: race.ice,
    remaining: endurance ? Math.ceil((endurance.duration - endurance.time) / 1000) : 0,
  }
}

export default function ReindeerRally() {
  const [trackIndex, setTrackIndex] = useState(0)
  const [mode, setMode] = useState<Mode>('sprint')
  const [minutes, setMinutes] = useState<EnduranceMinutes>(15)
  const [ghost, setGhost] = useState(() => readGhost(TRACKS[0]))
  const [draw] = useState(createRallyPainter)
  const [status, setStatus] = useState<Status>('ready')
  const [hud, setHud] = useState(() => stats(newRally()))
  const [result, setResult] = useState<Result | null>(null)
  const [standings, setStandings] = useState<ReturnType<typeof enduranceStandings>>([])
  const [race] = useState(() => ({ current: newRally() }))
  const endurance = useRef<Endurance | null>(null)
  const lastFrame = useRef(0)
  const playing = useRef(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cabinet = useRef<HTMLDivElement>(null)
  const keys = useRef<Partial<Record<Control, boolean>>>({})
  const pointers = useRef<Partial<Record<Control, number>>>({})
  const track = TRACKS[trackIndex]
  const activeRace = status === 'playing' || status === 'paused'

  const render = useCallback(() => {
    const context = canvas.current && prepareCanvas(canvas.current, W, H)
    if (context) draw(context, track, race.current, ghost, endurance.current)
  }, [draw, track, race, ghost])
  useRedrawOnResize(canvas, render)
  useEffect(render, [render])
  useEffect(() => {
    const panel = cabinet.current
    if (status !== 'playing' || !panel) return
    if (panel.getBoundingClientRect().bottom > window.innerHeight) panel.scrollIntoView({ block: 'end' })
    panel.focus({ preventScroll: true })
  }, [status])

  const release = useCallback(() => { keys.current = {};pointers.current = {} }, [])
  const pause = useCallback(() => {
    if (!playing.current) return
    playing.current = false
    release()
    setStatus('paused')
  }, [release])
  usePauseWhenHidden(pause)

  function reset(nextMode: Mode, duration = minutes) {
    race.current = newRally()
    endurance.current = nextMode === 'endurance' ? newEndurance(race.current, duration) : null
    setStandings(endurance.current ? enduranceStandings(race.current, endurance.current) : [])
    setHud(stats(race.current, endurance.current))
    setResult(null)
  }

  function start() {
    reset(mode)
    lastFrame.current = performance.now()
    release()
    playing.current = true
    setStatus('playing')
    render()
  }

  function resume() {
    lastFrame.current = performance.now()
    playing.current = true
    setStatus('playing')
  }

  useAnimationLoop((dt, now) => {
    if (!playing.current) return
    const current = race.current
    const active = (control: Control) => keys.current[control] || pointers.current[control] !== undefined
    const steering = Number(!!active('right')) - Number(!!active('left'))
    const braking = !!active('brake')
    const marathon = endurance.current
    if (marathon) {
      // Race clock follows game time, matching the capped physics step (fair on slow computers).
      advanceEndurance(track, current, marathon, dt, dt, steering, braking)
      lastFrame.current = now
      const order = enduranceStandings(current, marathon)
      setStandings(previous => order.every((entry, index) => previous[index]?.name === entry.name && previous[index].laps === entry.laps) ? previous : order)
      if (marathon.time >= marathon.duration) {
        playing.current = false
        release()
        setResult({ mode: 'endurance', position: order.findIndex(entry => entry.name === 'You') + 1, laps: current.laps, minutes: marathon.minutes })
        setStatus('over')
      }
    } else {
      drive(track, current, dt, steering, braking)
    }
    render()
    const next = stats(current, marathon)
    setHud(previous => previous.elapsed === next.elapsed && previous.progress === next.progress && previous.boosts === next.boosts
      && previous.ice === next.ice && previous.remaining === next.remaining ? previous : next)
    if (!marathon && current.progress === 1) {
      const personalBest = !ghost || current.time < ghost.time
      if (personalBest) {
        const record = { time: current.time, samples: current.samples }
        try {
          localStorage.setItem(ghostKey(track), JSON.stringify(record))
        } catch { /* The current session still keeps its ghost. */ }
        setGhost(record)
        saveBestIfBetter(GAME_ID, current.time, true)
      }
      playing.current = false
      release()
      setResult({ mode: 'sprint', time: current.time, personalBest })
      setStatus('over')
    }
  }, status === 'playing')

  function selectTrack(index: number) {
    setTrackIndex(index);setGhost(readGhost(TRACKS[index]));setStatus('ready')
    reset(mode)
  }

  function selectMode(next: Mode) {
    if (mode === next) return
    setMode(next)
    setStatus('ready')
    reset(next)
    render()
  }

  function selectDuration(next: EnduranceMinutes) {
    if (minutes === next) return
    setMinutes(next)
    setStatus('ready')
    reset(mode, next)
    render()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Escape') {
      event.preventDefault()
      if (event.repeat) return // holding Esc must not flicker pause on and off
      if (status === 'playing') pause()
      else if (status === 'paused') resume()
      return
    }
    const control = mapControl(event.key)
    if (control && playing.current) { event.preventDefault();keys.current[control] = true }
  }

  function hold(control: Control, event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return
    pointers.current[control] = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function free(control: Control, event: PointerEvent<HTMLButtonElement>) {
    if (pointers.current[control] === event.pointerId) delete pointers.current[control]
  }

  function controlButton(control: Control, label: string, icon: ReactNode) {
    return <button type="button" className="winter-control" aria-label={label}
      onPointerDown={(event) => hold(control, event)}
      onPointerUp={(event) => free(control, event)}
      onPointerCancel={(event) => free(control, event)}
      onLostPointerCapture={(event) => free(control, event)}
      onKeyDown={(event) => {
        if (event.key === ' ' || event.key === 'Enter') { event.preventDefault();keys.current[control] = true }
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') delete keys.current[control]
      }}
      onBlur={() => { delete keys.current[control] }}
    >{icon}{label}</button>
  }

  return (
    <GameShell emoji="🏁" title="Reindeer Rally" subtitle="Chase your fastest lap or race three computer opponents in a timed event."
      aside={<><HowTo items={[
        'The sleigh accelerates automatically. Hold Left or Right to move across the road.',
        'Steer with ← and → or A and D. Hold Space or ↓ to brake through icy turns.',
        'Mint chevrons boost you. Snowbanks slow you down and walls cost speed.',
        mode === 'sprint' ? 'Beat your personal best to replace the translucent ghost on that track.'
          : 'You drive the pink sled. The race ends at 0:00 and the furthest sled wins.',
      ]} />{mode === 'sprint' && <BestNote ranked={false} text={ghost ? `Best lap: ${time(ghost.time)}.` : 'Finish one lap to record a ghost.'} />}</>}
    >
      <div className="rally-arena">
        <div className="rally-dashboard">
          <GamePicker label="Track" icon={Flag} choices={trackChoices} value={trackIndex} onChange={selectTrack} disabled={activeRace} />
          <div className="rally-modes" role="group" aria-label="Race mode">
            <button type="button" disabled={activeRace} aria-pressed={mode === 'sprint'} onClick={() => selectMode('sprint')}>Sprint</button>
            <button type="button" disabled={activeRace} aria-pressed={mode === 'endurance'} onClick={() => selectMode('endurance')}>Endurance</button>
          </div>
          {mode === 'endurance' && (
            <div className="rally-durations" role="group" aria-label="Race duration">
              {ENDURANCE_MINUTES.map(duration => (
                <button key={duration} type="button" disabled={activeRace} aria-pressed={minutes === duration} onClick={() => selectDuration(duration)}>
                  {duration} min
                </button>
              ))}
            </div>
          )}
          <HudBar>
            {mode === 'sprint'
              ? <strong>Lap <span className="tabular-nums">{(hud.elapsed / 10).toFixed(1)} s</span></strong>
              : <strong>Time left <span className="tabular-nums" role="timer">{formatClock(hud.remaining)}</span></strong>}
            <span aria-label={`${hud.progress}% through the lap`}>{hud.progress}%</span>
            <span className="inline-flex items-center gap-1" aria-label={`${hud.boosts} boosts`}><Zap size={15} aria-hidden="true" /> {hud.boosts}</span>
            {hud.ice && <span className="rally-ice inline-flex items-center gap-1"><Snowflake size={15} /> Ice</span>}
          </HudBar>
        </div>
        <div className="winter-cabinet has-controls" ref={cabinet} data-playing={status === 'playing'} tabIndex={0}
          aria-label="Rally track. Left and right to steer, space to brake." onKeyDown={onKeyDown}
          onKeyUp={(event) => { const control = mapControl(event.key);if (control) delete keys.current[control] }}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) release() }}
        >
          <div className="winter-stage">
            <canvas ref={canvas} style={{ aspectRatio: `${W} / ${H}` }} aria-hidden="true" />
            {status === 'ready' && <Overlay>
              <Flag className="mx-auto text-emerald-700" size={32} /><h2 className="mt-2 text-lg font-bold">Race {track.name}</h2>
              <p className="mt-1 text-sm text-neutral-c">{mode === 'endurance' ? `Race Holly, Comet, and Frost for ${minutes} minutes.`
                : ghost ? 'Chase your translucent ghost to a new best.' : 'Finish your first lap to record a ghost.'}</p>
              <div className="winter-result"><PrimaryButton onClick={start}><Play size={17} /> Start race</PrimaryButton></div>
            </Overlay>}
            {status === 'paused' && <Overlay><h2 className="text-lg font-bold">Paused</h2><div className="winter-result">
              <PrimaryButton onClick={resume}><Play size={17} /> Resume</PrimaryButton><AllGameLink />
            </div></Overlay>}
            {status === 'over' && result && <Overlay>
              <Flag className="mx-auto text-emerald-700" size={32} /><h2 className="mt-2 text-lg font-bold">{result.mode === 'endurance'
                ? (result.position === 1 ? 'You won the race!' : 'Race complete!') : result.personalBest ? 'New best lap!' : 'Lap complete!'}</h2>
              <p className="text-3xl font-extrabold tabular-nums text-primary-a">{result.mode === 'endurance'
                ? `Place ${result.position} of ${standings.length}` : time(result.time)}</p>
              <p className="mt-1 text-sm text-neutral-c">{result.mode === 'endurance'
                ? `${result.laps} completed laps in ${result.minutes} minutes`
                : result.personalBest ? 'Your ghost is ready for the next race.' : `Personal best ${time(ghost?.time ?? result.time)}`}</p>
              <GameResultActions onReplay={start} />
            </Overlay>}
          </div>
          {status === 'playing' && <div className="winter-controls rally-controls">
            {controlButton('left', 'Left', <ArrowLeft size={18} />)}
            {controlButton('brake', 'Brake', null)}
            {controlButton('right', 'Right', <ArrowRight size={18} />)}
            <PauseButton onPause={() => { pause(); cabinet.current?.focus() }} />
          </div>}
        </div>
        {mode === 'endurance' && (
          <section className="rally-standings" aria-label="Race standings">
            <h2>{status === 'over' ? 'Final standings' : 'Standings'}</h2>
            <ol>
              {standings.map(({ name, color, laps }, index) => (
                <li key={name} data-player={name === 'You'}><span><b aria-hidden="true">{index + 1}</b><i style={{ background: color }} />{name}</span><span>{laps} {laps === 1 ? 'lap' : 'laps'}</span></li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </GameShell>
  )
}
