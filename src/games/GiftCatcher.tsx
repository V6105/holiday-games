import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Play, Trophy } from 'lucide-react'
import { AllGameLink, GameResultActions, GameShell, HudBar, Overlay, PauseButton, PrimaryButton, prepareCanvas, readBest as readStoredBest, saveBestIfBetter, useRedrawOnResize } from './shared'

// Gift Catcher: an optional holiday mini-game.
//
// Isolation rules (so it can never slow the page down):
//  - Lives on its own lazily loaded route; nothing here loads unless the user opens it.
//  - The animation loop runs only while a round is being played, and pauses itself
//    when the tab is hidden. Leaving the page stops it completely.
//  - Keyboard input is read only while the game area has focus, never on window.
//  - The best score is kept in this browser only.

const W = 720
const H = 480
// Every round lasts 10 minutes. Difficulty climbs over the first 5 minutes and
// then holds, so a long round stays playable instead of becoming impossible.
const ROUND_MS = 10 * 60_000
const RAMP_MS = 5 * 60_000
const START_LIVES = 3
const FOLDER_W = 116
const FOLDER_H = 54
const FOLDER_Y = H - FOLDER_H - 14
const CARD_W = 150
const CARD_H = 38
const KEY_SPEED = 0.62 // px per ms

type Kind = 'good' | 'bad' | 'bonus'
type Item = { x: number; y: number; vy: number; kind: Kind; label: string; icon: string }
type Popup = { x: number; y: number; text: string; color: string; life: number }
type Flake = { x: number; y: number; r: number; vy: number }
type Status = 'ready' | 'playing' | 'paused' | 'over'

const GOOD_DOCS = [
  { label: 'Sale Deed', icon: '📜' },
  { label: '7/12 Extract', icon: '🗂️' },
  { label: 'Mutation Entry', icon: '📑' },
  { label: 'Tax Receipt', icon: '🧾' },
  { label: 'Approved Plan', icon: '📐' },
  { label: 'Valid NOC', icon: '✅' },
]
const RED_FLAGS = [
  { label: 'Missing Page', icon: '❓' },
  { label: 'Expired NOC', icon: '⌛' },
  { label: 'Date Mismatch', icon: '📅' },
  { label: 'Unsigned Copy', icon: '✍️' },
  { label: 'Unpaid Charge', icon: '⚠️' },
]
const BONUS = { label: 'Clear Title', icon: '🎁' }

const COLORS: Record<Kind, { border: string; text: string }> = {
  good: { border: '#16a34a', text: '#14532d' },
  bad: { border: '#dc2626', text: '#7f1d1d' },
  bonus: { border: '#d97706', text: '#78350f' },
}

type Game = {
  roundMs: number
  items: Item[]
  popups: Popup[]
  flakes: Flake[]
  folderX: number
  targetX: number | null
  keys: { left: boolean; right: boolean }
  elapsed: number
  spawnIn: number
  sleighT: number
  score: number
  lives: number
  combo: number
  caught: number
  flagsHit: number
  hurtFlash: number
}

function makeFlakes(): Flake[] {
  return Array.from({ length: 70 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 0.8 + Math.random() * 2,
    vy: 0.015 + Math.random() * 0.03,
  }))
}

function newGame(roundMs: number = ROUND_MS): Game {
  return {
    roundMs,
    items: [],
    popups: [],
    flakes: makeFlakes(),
    folderX: W / 2 - FOLDER_W / 2,
    targetX: null,
    keys: { left: false, right: false },
    elapsed: 0,
    spawnIn: 600,
    sleighT: 0,
    score: 0,
    lives: START_LIVES,
    combo: 0,
    caught: 0,
    flagsHit: 0,
    hurtFlash: 0,
  }
}

function sleighX(t: number) {
  return W / 2 + Math.sin(t / 1400) * (W / 2 - 90) + Math.sin(t / 530) * 40
}

function readBest(): number {
  return readStoredBest('giftCatcher') ?? 0
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function draw(ctx: CanvasRenderingContext2D, g: Game) {
  // Night sky
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#0b1d3a')
  sky.addColorStop(1, '#1e3a5f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  // Snow
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  for (const f of g.flakes) {
    ctx.beginPath()
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Snowy ground
  ctx.fillStyle = '#e8f0f8'
  ctx.beginPath()
  ctx.moveTo(0, H)
  ctx.lineTo(0, H - 18)
  for (let x = 0; x <= W; x += 40) ctx.quadraticCurveTo(x + 20, H - 26, x + 40, H - 18)
  ctx.lineTo(W, H)
  ctx.closePath()
  ctx.fill()

  // Sleigh dropping the documents
  ctx.font = '30px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('🛷🎅', sleighX(g.sleighT), 30)

  // Falling cards
  ctx.font = '600 15px system-ui, "Segoe UI", sans-serif'
  for (const it of g.items) {
    const c = COLORS[it.kind]
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 6
    ctx.fillStyle = '#ffffff'
    roundRect(ctx, it.x, it.y, CARD_W, CARD_H, 8)
    ctx.fill()
    ctx.restore()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = c.border
    roundRect(ctx, it.x, it.y, CARD_W, CARD_H, 8)
    ctx.stroke()
    ctx.fillStyle = c.text
    ctx.textAlign = 'left'
    ctx.fillText(`${it.icon} ${it.label}`, it.x + 9, it.y + CARD_H / 2 + 1)
  }

  // Folder (the player)
  const fx = g.folderX
  ctx.fillStyle = '#b45309'
  roundRect(ctx, fx + 8, FOLDER_Y - 10, 44, 16, 5)
  ctx.fill()
  ctx.fillStyle = '#f59e0b'
  roundRect(ctx, fx, FOLDER_Y, FOLDER_W, FOLDER_H, 9)
  ctx.fill()
  ctx.fillStyle = '#fde68a'
  roundRect(ctx, fx + 6, FOLDER_Y + 6, FOLDER_W - 12, 6, 3)
  ctx.fill()
  ctx.fillStyle = '#78350f'
  ctx.textAlign = 'center'
  ctx.font = '700 15px system-ui, "Segoe UI", sans-serif'
  ctx.fillText('Clean File', fx + FOLDER_W / 2, FOLDER_Y + FOLDER_H / 2 + 5)

  // Score popups
  ctx.font = '800 18px system-ui, "Segoe UI", sans-serif'
  for (const p of g.popups) {
    ctx.globalAlpha = Math.max(0, p.life / 900)
    ctx.fillStyle = p.color
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.globalAlpha = 1

  // Red flash after catching a red flag
  if (g.hurtFlash > 0) {
    ctx.fillStyle = `rgba(220,38,38,${(g.hurtFlash / 350) * 0.28})`
    ctx.fillRect(0, 0, W, H)
  }
}

/** Advances the game by dt ms. Returns true when the round has ended. */
function update(g: Game, dt: number): boolean {
  g.elapsed += dt
  g.sleighT += dt
  const progress = Math.min(1, g.elapsed / RAMP_MS)

  for (const f of g.flakes) {
    f.y += f.vy * dt
    if (f.y > H) {
      f.y = -4
      f.x = Math.random() * W
    }
  }

  // Player movement: keyboard takes priority, otherwise glide toward the pointer.
  if (g.keys.left || g.keys.right) {
    g.targetX = null
    g.folderX += (g.keys.right ? 1 : -1) * KEY_SPEED * dt
  } else if (g.targetX != null) {
    const goal = g.targetX - FOLDER_W / 2
    g.folderX += (goal - g.folderX) * Math.min(1, dt / 60)
  }
  g.folderX = Math.max(0, Math.min(W - FOLDER_W, g.folderX))

  // Spawning: faster and with more red flags as the round goes on.
  g.spawnIn -= dt
  if (g.spawnIn <= 0) {
    g.spawnIn = 1150 - progress * 500 + Math.random() * 250
    const roll = Math.random()
    const badChance = 0.28 + progress * 0.14
    const kind: Kind = roll < 0.05 ? 'bonus' : roll < 0.05 + badChance ? 'bad' : 'good'
    const pick =
      kind === 'bonus'
        ? BONUS
        : kind === 'bad'
          ? RED_FLAGS[Math.floor(Math.random() * RED_FLAGS.length)]
          : GOOD_DOCS[Math.floor(Math.random() * GOOD_DOCS.length)]
    const x = Math.max(4, Math.min(W - CARD_W - 4, sleighX(g.sleighT) - CARD_W / 2))
    g.items.push({
      x,
      y: 48,
      vy: 0.065 + Math.random() * 0.035 + progress * 0.1, // px per ms: gentle start, ~2x by the end
      kind,
      label: pick.label,
      icon: pick.icon,
    })
  }

  // Move cards, check catches and misses.
  const kept: Item[] = []
  for (const it of g.items) {
    it.y += it.vy * dt
    const bottom = it.y + CARD_H
    const overlapsX = it.x + CARD_W > g.folderX + 6 && it.x < g.folderX + FOLDER_W - 6
    if (bottom >= FOLDER_Y && it.y < FOLDER_Y + 18 && overlapsX) {
      const cx = it.x + CARD_W / 2
      if (it.kind === 'bad') {
        g.lives -= 1
        g.combo = 0
        g.flagsHit += 1
        g.hurtFlash = 350
        g.popups.push({ x: cx, y: FOLDER_Y - 10, text: `${it.label}! −1 ❤`, color: '#fca5a5', life: 900 })
      } else {
        const points = it.kind === 'bonus' ? 50 : 10 + Math.min(g.combo, 10) * 2
        g.score += points
        g.combo += 1
        g.caught += 1
        g.popups.push({
          x: cx,
          y: FOLDER_Y - 10,
          text: `+${points}`,
          color: it.kind === 'bonus' ? '#fcd34d' : '#86efac',
          life: 900,
        })
      }
      continue
    }
    if (it.y > H) {
      if (it.kind !== 'bad') g.combo = 0 // a missed document breaks the streak
      continue
    }
    kept.push(it)
  }
  g.items = kept

  for (const p of g.popups) {
    p.life -= dt
    p.y -= dt * 0.04
  }
  g.popups = g.popups.filter((p) => p.life > 0)
  g.hurtFlash = Math.max(0, g.hurtFlash - dt)

  return g.lives <= 0 || g.elapsed >= g.roundMs
}

export default function GiftCatcher() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game>(newGame())
  const statusRef = useRef<Status>('ready')
  const rafRef = useRef<number | null>(null)

  const [status, setStatus] = useState<Status>('ready')
  const [hud, setHud] = useState({ score: 0, lives: START_LIVES, seconds: ROUND_MS / 1000, combo: 0 })
  const [best, setBest] = useState(readBest)
  const [result, setResult] = useState<{ score: number; caught: number; flagsHit: number; newBest: boolean } | null>(null)

  const changeStatus = useCallback((next: Status) => {
    statusRef.current = next
    setStatus(next)
  }, [])

  const render = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas && prepareCanvas(canvas, W, H)
    if (ctx) draw(ctx, gameRef.current)
  }, [])
  useRedrawOnResize(canvasRef, render)

  const stopLoop = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
  }, [])

  const finishRound = useCallback(() => {
    stopLoop()
    const g = gameRef.current
    const newBest = saveBestIfBetter('giftCatcher', g.score) && g.score > 0
    if (newBest) setBest(g.score)
    setResult({ score: g.score, caught: g.caught, flagsHit: g.flagsHit, newBest })
    changeStatus('over')
  }, [changeStatus, stopLoop])

  const startLoop = useCallback(() => {
    stopLoop()
    let last = performance.now()
    const tick = (now: number) => {
      if (statusRef.current !== 'playing') return
      const dt = Math.min(50, now - last) // clamp so a slow frame can't teleport cards
      last = now
      const g = gameRef.current
      const ended = update(g, dt)
      render()
      const seconds = Math.max(0, Math.ceil((g.roundMs - g.elapsed) / 1000))
      setHud((h) =>
        h.score === g.score && h.lives === g.lives && h.seconds === seconds && h.combo === g.combo
          ? h
          : { score: g.score, lives: Math.max(0, g.lives), seconds, combo: g.combo },
      )
      if (ended) {
        finishRound()
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [finishRound, render, stopLoop])

  const startRound = useCallback(() => {
    gameRef.current = newGame()
    setResult(null)
    setHud({ score: 0, lives: START_LIVES, seconds: ROUND_MS / 1000, combo: 0 })
    changeStatus('playing')
    stageRef.current?.focus()
    startLoop()
  }, [changeStatus, startLoop])

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return
    stopLoop()
    changeStatus('paused')
  }, [changeStatus, stopLoop])

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return
    changeStatus('playing')
    stageRef.current?.focus()
    startLoop()
  }, [changeStatus, startLoop])

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) pause()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      statusRef.current = 'paused'
      stopLoop()
    }
  }, [pause, stopLoop])

  function setKey(e: KeyboardEvent<HTMLDivElement>, down: boolean) {
    const k = e.key
    const keys = gameRef.current.keys
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = down
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = down
    else return
    e.preventDefault() // only stops the page scrolling while the game has focus
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault()
      if (statusRef.current === 'playing') pause()
      else if (statusRef.current === 'paused') resume()
      return
    }
    if ((e.key === 'Enter' || e.key === ' ') && statusRef.current !== 'playing') {
      e.preventDefault()
      if (statusRef.current === 'paused') resume()
      else startRound()
      return
    }
    setKey(e, true)
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (statusRef.current !== 'playing') return
    const rect = e.currentTarget.getBoundingClientRect()
    gameRef.current.targetX = ((e.clientX - rect.left) / rect.width) * W
  }

  return (
    <GameShell
      emoji="🎅📂"
      title="Gift Catcher"
      subtitle="Catch clean property documents and dodge the red flags."
      rank={{ board: 'giftCatcher' }}
      aside={
        <>
          <div>
            <h3 className="font-bold text-neutral-a">How to play</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-b">
              <li>Drag the folder on a touch screen, move the mouse, or press <b>← →</b> (A / D also work).</li>
              <li>Catch documents in a row to build a 🔥 streak for extra points.</li>
              <li>A red flag in your folder costs a ❤️.</li>
              <li><b>Esc</b> pauses. Switching tabs pauses too.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-green-700">Catch these ✔</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {GOOD_DOCS.map((d) => (
                <span key={d.label} className="rounded-md border-2 border-green-600 px-2 py-0.5 text-xs font-semibold text-green-900">
                  {d.icon} {d.label}
                </span>
              ))}
              <span className="rounded-md border-2 border-amber-600 px-2 py-0.5 text-xs font-semibold text-amber-900">
                {BONUS.icon} {BONUS.label} +50
              </span>
            </div>
          </div>
          <div>
            <h3 className="font-bold text-red-700">Avoid these ✖</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {RED_FLAGS.map((d) => (
                <span key={d.label} className="rounded-md border-2 border-red-600 px-2 py-0.5 text-xs font-semibold text-red-900">
                  {d.icon} {d.label}
                </span>
              ))}
            </div>
          </div>
          <p className="text-xs text-neutral-c">A new best also counts for the Top 3.</p>
        </>
      }
    >
      {/* HUD */}
      <HudBar>
        <span className="font-semibold text-neutral-a">
          Score <span className="ml-1 tabular-nums text-primary-a">{hud.score}</span>
          {hud.combo >= 3 && <span className="ml-2 text-xs font-bold text-green-600">🔥 x{hud.combo}</span>}
        </span>
        <span className="tabular-nums text-neutral-b" aria-label={`${hud.lives} lives left`}>
          {'❤️'.repeat(hud.lives)}
          <span className="opacity-30">{'🤍'.repeat(START_LIVES - hud.lives)}</span>
        </span>
        <span className="font-semibold tabular-nums text-neutral-a">
          ⏱ {Math.floor(hud.seconds / 60)}:{String(hud.seconds % 60).padStart(2, '0')}
        </span>
        {status === 'playing' ? (
          <PauseButton onPause={pause} />
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-neutral-c">
            <Trophy className="h-4 w-4 text-amber-500" /> Best {best}
          </span>
        )}
      </HudBar>

      {/* Stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => setKey(e, false)}
        onBlur={() => {
          gameRef.current.keys.left = false
          gameRef.current.keys.right = false
        }}
        className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl border bg-[#0b1d3a] border-neutral-e shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-a/40"
        aria-label="Gift Catcher game area. Drag or use the left and right arrow keys to move the folder."
      >
        <canvas
          ref={canvasRef}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerMove}
          className="col-start-1 row-start-1 block h-auto w-full self-center touch-none"
          style={{ aspectRatio: `${W} / ${H}` }}
        />

        {status !== 'playing' && (
          <Overlay>
            {status === 'ready' && (
              <>
                <p className="text-3xl">🎅📂</p>
                <h2 className="mt-2 text-lg font-bold text-neutral-a">Catch the clean documents!</h2>
                <p className="mt-1 text-sm text-neutral-c">
                  Santa is dropping property papers. Catch the valid ones in your folder and dodge the red flags.
                  You have 10 minutes and 3 lives.
                </p>
                <div className="mt-4">
                  <PrimaryButton onClick={startRound}>
                    <Play className="h-4 w-4" /> Start
                  </PrimaryButton>
                </div>
              </>
            )}
            {status === 'paused' && (
              <>
                <h2 className="text-lg font-bold text-neutral-a">Paused</h2>
                <p className="mt-1 text-sm text-neutral-c">Take your time. The game waits for you.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <PrimaryButton onClick={resume}>
                    <Play className="h-4 w-4" /> Resume
                  </PrimaryButton>
                  <AllGameLink />
                </div>
              </>
            )}
            {status === 'over' && result && (
              <>
                <p className="text-3xl">{result.newBest ? '🏆' : '🎄'}</p>
                <h2 className="mt-1 text-lg font-bold text-neutral-a">
                  {result.newBest ? 'New best score!' : 'Round over'}
                </h2>
                <p className="mt-2 text-3xl font-extrabold tabular-nums text-primary-a">{result.score}</p>
                <p className="mt-2 text-sm text-neutral-c">
                  {result.caught} documents filed · {result.flagsHit} red flag{result.flagsHit === 1 ? '' : 's'} caught
                </p>
                <p className="text-xs text-neutral-c">Your best: {best}</p>
                <GameResultActions onReplay={startRound} rankBoard="giftCatcher" />
              </>
            )}
          </Overlay>
        )}
      </div>
    </GameShell>
  )
}
