import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import CanvasGame, { BOARD_H, BOARD_W, drawPopups, movePopups, type Popup, type Point } from './CanvasGame'
import { UI_FONT, roundRect } from '../shared'

// Jingle Beat: bells fall in four lanes; hit each one as it reaches the drums.
// Fully playable without sound. The tune (Jingle Bells, 1857) is off until switched on.

const LANES = [75, 185, 295, 405]
const COLORS = ['#ff7b89', '#ffd166', '#7ee0b5', '#7cc7ff']
const ARROWS = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight']
const LETTERS = ['d', 'f', 'j', 'k']
const TURN = [Math.PI, Math.PI / 2, -Math.PI / 2, 0] // way each lane's arrow points
const LINE_Y = 500
const PERFECT_MS = 75
const GOOD_MS = 150
const SONG_MS = 58_000
const [C, D, E, F, G] = [523.25, 587.33, 659.25, 698.46, 783.99]
const TUNE = [E, E, E, E, E, E, E, G, C, D, E, F, F, F, F, F, E, E, E, E, D, D, E, D, G, E, E, E, E, E, E, E, G, C, D, E, F, F, F, F, F, E, E, E, G, G, F, D, C]

type Note = { at: number; fall: number; lane: number; tone: number; state: 'coming' | 'hit' | 'missed' }
type Game = {
  over: boolean; score: number; t: number; notes: Note[]; combo: number; longest: number; hits: number
  glow: number[]; popups: Popup[]; bump: number; play: (tone: number) => void
}

export function makeSong(): Note[] {
  const notes: Note[] = []
  let lane = 1
  let tone = 0
  const add = (at: number, sameAs?: number) => {
    // never the same lane three times running, and a double always uses two lanes
    let next = Math.floor(Math.random() * 4)
    const [a, b] = notes.slice(-2)
    while (next === sameAs || (a && b && a.lane === next && b.lane === next)) next = (next + 1) % 4
    lane = next
    notes.push({ at, fall: 1900 - 600 * (at / SONG_MS), lane, tone: TUNE[tone % TUNE.length], state: 'coming' })
  }
  for (let at = 2300; at < SONG_MS;) {
    const progress = at / SONG_MS
    const beat = 60_000 / (90 + 45 * progress)
    add(at)
    if (progress > 0.5 && Math.random() < 0.16) add(at, lane)
    tone += 1
    if (progress > 0.25 && Math.random() < 0.15 + 0.35 * progress) {
      add(at + beat / 2)
      tone += 1
    }
    at += beat
  }
  return notes
}

const multiplier = (combo: number) => Math.min(4, 1 + Math.floor(combo / 10))

function say(game: Game, lane: number, text: string, color: string) {
  game.popups.push({ x: LANES[lane], y: LINE_Y - 48, text, color, life: 650 })
}

function strike(game: Game, lane: number) {
  game.glow[lane] = 1
  let target: Note | undefined
  for (const note of game.notes) {
    if (note.at - game.t > GOOD_MS) break
    if (note.state === 'coming' && note.lane === lane && Math.abs(note.at - game.t) <= GOOD_MS) { target = note; break }
  }
  if (!target) {
    // pressing with nothing there ends the combo, so mashing every lane never pays
    game.combo = 0
    return
  }
  const perfect = Math.abs(target.at - game.t) <= PERFECT_MS
  target.state = 'hit'
  game.hits += 1
  game.combo += 1
  game.longest = Math.max(game.longest, game.combo)
  game.score += (perfect ? 100 : 50) * multiplier(game.combo)
  game.bump = 1
  game.play(target.tone)
  say(game, lane, perfect ? 'Perfect!' : 'Good', perfect ? '#ffe08a' : '#e7f0ff')
}

function step(game: Game, dt: number) {
  game.t += dt
  for (const note of game.notes) {
    if (note.at > game.t) break
    if (note.state === 'coming' && game.t - note.at > GOOD_MS) {
      note.state = 'missed'
      game.combo = 0
      say(game, note.lane, 'Miss', '#ff9aa5')
    }
  }
  game.glow = game.glow.map((value) => Math.max(0, value - dt / 220))
  game.bump = Math.max(0, game.bump - dt / 260)
  game.popups = movePopups(game.popups, dt)
  if (game.t > game.notes[game.notes.length - 1].at + 1200) game.over = true
}

function drawBell(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, lane: number, alpha = 1) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  ctx.fillStyle = '#1a2145'
  ctx.beginPath()
  ctx.arc(0, 23, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(-28, 20)
  ctx.quadraticCurveTo(-19, 10, -19, -6)
  ctx.quadraticCurveTo(-17, -26, 0, -26)
  ctx.quadraticCurveTo(17, -26, 19, -6)
  ctx.quadraticCurveTo(19, 10, 28, 20)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffffff66'
  ctx.fillRect(-28, 14, 56, 4)
  drawArrow(ctx, lane, '#1a2145', 0, -3)
  ctx.restore()
}

function drawArrow(ctx: CanvasRenderingContext2D, lane: number, color: string, x: number, y: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(TURN[lane])
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.moveTo(2, -7); ctx.lineTo(9, 0); ctx.lineTo(2, 7)
  ctx.stroke()
  ctx.restore()
}

function draw(ctx: CanvasRenderingContext2D, game: Game) {
  const sky = ctx.createLinearGradient(0, 0, 0, BOARD_H)
  sky.addColorStop(0, '#1b1746')
  sky.addColorStop(1, '#4a2769')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
  // stage lights sway slowly
  for (let i = 0; i < 3; i += 1) {
    const lean = Math.sin(game.t / 1700 + i * 2) * 90
    ctx.fillStyle = ['#ff7b8918', '#ffd16614', '#7cc7ff18'][i]
    ctx.beginPath()
    ctx.moveTo(100 + i * 140, -10); ctx.lineTo(30 + i * 140 + lean, 460); ctx.lineTo(190 + i * 140 + lean, 460)
    ctx.fill()
  }
  LANES.forEach((x, lane) => {
    ctx.fillStyle = '#ffffff0d'
    roundRect(ctx, x - 48, -12, 96, LINE_Y + 52, 14)
    ctx.fill()
    if (game.glow[lane] > 0) {
      ctx.globalAlpha = game.glow[lane] * 0.35
      ctx.fillStyle = COLORS[lane]
      ctx.fill()
      ctx.globalAlpha = 1
    }
    // drum
    const press = game.glow[lane] * 4
    ctx.fillStyle = '#7d2a3c'
    roundRect(ctx, x - 42, LINE_Y + press, 84, 40, 9)
    ctx.fill()
    ctx.strokeStyle = COLORS[lane]
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.ellipse(x, LINE_Y + press, 42, 17, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#f7efe4'
    ctx.fill()
    ctx.stroke()
    drawArrow(ctx, lane, '#3b2145', x, LINE_Y + press)
  })
  for (const note of game.notes) {
    const left = note.at - game.t
    if (left > note.fall) continue
    if (note.state === 'coming') drawBell(ctx, LANES[note.lane], LINE_Y - (left / note.fall) * (LINE_Y + 40), COLORS[note.lane], note.lane)
    else if (note.state === 'missed' && left > -450) drawBell(ctx, LANES[note.lane], LINE_Y - (left / note.fall) * (LINE_Y + 40), '#8b86a8', note.lane, 0.5)
  }
  // the crowd bounces on the beat
  for (let i = 0; i < 13; i += 1) {
    const y = 584 - Math.abs(Math.sin(game.t / 330 + i * 1.3)) * 9
    ctx.fillStyle = i % 2 ? '#241743' : '#2d1c50'
    ctx.beginPath()
    ctx.arc(i * 40, y, 17, 0, Math.PI * 2)
    ctx.moveTo(i * 40 - 15, y - 8); ctx.lineTo(i * 40 + 5, y - 38); ctx.lineTo(i * 40 + 15, y - 8)
    ctx.fill()
    ctx.fillRect(i * 40 - 22, y + 8, 44, 40)
  }
  if (game.combo >= 5) {
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffffffe6'
    ctx.font = `800 ${24 + game.bump * 7}px ${UI_FONT}`
    ctx.fillText(`${game.combo} combo${multiplier(game.combo) > 1 ? `  x${multiplier(game.combo)}` : ''}`, BOARD_W / 2, 40)
  }
  drawPopups(ctx, game.popups)
}

function onPointer(game: Game, type: string, point: Point) {
  if (type === 'down') strike(game, Math.max(0, Math.min(3, Math.floor((point.x - 20) / 110))))
}

function onKey(game: Game, key: string, down: boolean, repeat: boolean) {
  const lane = ARROWS.includes(key) ? ARROWS.indexOf(key) : LETTERS.indexOf(key.toLowerCase())
  if (lane < 0) return false
  if (down && !repeat) strike(game, lane)
  return true
}

const status = (game: Game) => `${Math.max(0, Math.ceil((game.notes[game.notes.length - 1].at + 1200 - game.t) / 1000))} s left`
const summary = (game: Game) => `${game.hits} of ${game.notes.length} bells hit · longest combo ${game.longest}`

export default function JingleBeat() {
  const [sound, setSound] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const soundOn = useRef(false)
  useEffect(() => () => { void audio.current?.close() }, [])

  const play = useCallback((tone: number) => {
    const ctx = audio.current
    if (!ctx || !soundOn.current) return
    const oscillator = ctx.createOscillator()
    const volume = ctx.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.value = tone
    volume.gain.setValueAtTime(0.16, ctx.currentTime)
    volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45)
    oscillator.connect(volume).connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.46)
  }, [])

  const create = useCallback((): Game => ({
    over: false, score: 0, t: 0, notes: makeSong(), combo: 0, longest: 0, hits: 0, glow: [0, 0, 0, 0], popups: [], bump: 0, play,
  }), [play])

  function toggleSound() {
    soundOn.current = !soundOn.current
    if (soundOn.current && !audio.current) {
      try { audio.current = new AudioContext() } catch { soundOn.current = false }
    }
    setSound(soundOn.current)
  }

  return (
    <CanvasGame<Game>
      board="jingleBeat"
      title="Jingle Beat"
      emoji="🥁"
      subtitle="Holiday Corner · hit the bells on the beat."
      label="Jingle Beat game area. Press the matching arrow key, or tap a drum, as each bell lands."
      howTo={[
        <>Bells fall in four lanes. Press the matching <b>arrow key</b> (or <b>D F J K</b>), or tap the lane, as the bell reaches its drum.</>,
        <><b>Perfect</b> is 100 points, <b>Good</b> is 50.</>,
        <>Every 10 hits in a row raise your multiplier, up to <b>x4</b>.</>,
        'A miss, or a press with no bell there, ends the combo.',
        <>Sound is off until you turn it on. <b>Esc</b> pauses.</>,
      ]}
      intro={{ title: 'Keep the beat!', text: 'One minute of bells. It starts slow and gets quicker.' }}
      create={create}
      step={step}
      draw={draw}
      onPointer={onPointer}
      onKey={onKey}
      status={status}
      summary={summary}
      controls={
        <button type="button" onClick={toggleSound} aria-pressed={sound} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1 text-neutral-b hover:bg-neutral-g">
          {sound ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />} Sound {sound ? 'on' : 'off'}
        </button>
      }
    />
  )
}
