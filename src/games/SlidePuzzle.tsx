import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, RotateCcw } from 'lucide-react'
import {
  BestNote,
  EMOJI_FONT,
  GameResultActions,
  GameShell,
  HowTo,
  HudBar,
  Overlay,
  SecondaryButton,
  formatClock,
  prepareCanvas,
  readBest,
  roundRect,
  saveBestIfBetter,
  useRedrawOnResize,
} from './shared'
import { drawSlidePuzzlePicture, PICTURE, PUZZLES, type Puzzle } from './slidePuzzlePictures'

// Slide Puzzle: a festive picture cut into tiles; slide them back into place.
// The picture is drawn in code (no image files or external URLs) and each tile
// paints its own slice onto a small canvas. Plain DOM otherwise; no loop.

const pictureCache = new Map<Puzzle['id'], HTMLCanvasElement>()

/** Largest source picture kept; bigger tiles are scaled up slightly instead. */
const MAX_PICTURE_PIXELS = PICTURE * 2

function getPicture(id: Puzzle['id'], minPixels: number): HTMLCanvasElement {
  const wanted = Math.min(minPixels, MAX_PICTURE_PIXELS)
  const cached = pictureCache.get(id)
  if (cached && cached.width >= wanted) return cached
  const c = document.createElement('canvas')
  const pixels = Math.ceil(Math.max(wanted, PICTURE) / PICTURE) * PICTURE
  c.width = pixels
  c.height = pixels
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.scale(pixels / PICTURE, pixels / PICTURE)
    if (id === 'tree') drawTree(ctx)
    else drawSlidePuzzlePicture[id](ctx)
  }
  pictureCache.set(id, c)
  return c
}

function drawTree(ctx: CanvasRenderingContext2D) {
  const S = PICTURE
  const sky = ctx.createLinearGradient(0, 0, 0, S)
  sky.addColorStop(0, '#0b1d3a')
  sky.addColorStop(0.7, '#27466e')
  sky.addColorStop(1, '#3b5f8a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, S, S)

  // fixed "random" stars so the picture is identical every time
  let seed = 7
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  for (let i = 0; i < 90; i++) {
    ctx.beginPath()
    ctx.arc(rnd() * S, rnd() * S * 0.75, 0.8 + rnd() * 1.8, 0, Math.PI * 2)
    ctx.fill()
  }

  // moon
  ctx.fillStyle = '#fef9c3'
  ctx.beginPath()
  ctx.arc(480, 95, 44, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#16294a'
  ctx.beginPath()
  ctx.arc(498, 84, 40, 0, Math.PI * 2)
  ctx.fill()

  // snowy hills
  ctx.fillStyle = '#dbe7f3'
  ctx.beginPath()
  ctx.moveTo(0, 470)
  ctx.quadraticCurveTo(150, 410, 300, 455)
  ctx.quadraticCurveTo(450, 500, 600, 440)
  ctx.lineTo(600, 600)
  ctx.lineTo(0, 600)
  ctx.fill()
  ctx.fillStyle = '#f4f8fc'
  ctx.fillRect(0, 520, S, 80)

  // tree
  const layers = [
    { top: 150, base: 290, half: 95 },
    { top: 215, base: 380, half: 130 },
    { top: 290, base: 480, half: 165 },
  ]
  for (const l of layers) {
    ctx.fillStyle = '#166534'
    ctx.beginPath()
    ctx.moveTo(300, l.top)
    ctx.lineTo(300 + l.half, l.base)
    ctx.lineTo(300 - l.half, l.base)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#15803d'
    ctx.beginPath()
    ctx.moveTo(300, l.top)
    ctx.lineTo(300 + l.half, l.base)
    ctx.lineTo(300, l.base)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = '#78350f'
  ctx.fillRect(282, 480, 36, 44)

  // garland and ornaments
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 4
  for (const [y1, y2, x1, x2] of [
    [250, 285, 235, 375],
    [340, 375, 205, 405],
    [430, 470, 170, 440],
  ]) {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.quadraticCurveTo(300, y2 + 15, x2, y1 + 10)
    ctx.stroke()
  }
  const balls: [number, number, string][] = [
    [262, 270, '#ef4444'], [340, 262, '#3b82f6'], [300, 230, '#f59e0b'],
    [230, 360, '#a855f7'], [300, 345, '#ef4444'], [372, 352, '#22c55e'],
    [200, 455, '#3b82f6'], [265, 440, '#f59e0b'], [340, 448, '#ef4444'], [405, 455, '#a855f7'],
  ]
  for (const [x, y, color] of balls) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.beginPath()
    ctx.arc(x - 3, y - 4, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // star on top
  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 30 : 13
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    ctx.lineTo(300 + Math.cos(a) * r, 145 + Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()

  // gifts
  const gifts: [number, number, number, string][] = [
    [190, 500, 60, '#dc2626'], [345, 505, 52, '#2563eb'], [405, 515, 42, '#16a34a'],
  ]
  for (const [x, y, s, color] of gifts) {
    ctx.fillStyle = color
    roundRect(ctx, x, y, s, s * 0.75, 5)
    ctx.fill()
    ctx.fillStyle = '#fde68a'
    ctx.fillRect(x + s / 2 - 5, y, 10, s * 0.75)
    ctx.fillRect(x, y + s * 0.3, s, 8)
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `64px ${EMOJI_FONT}`
  ctx.fillText('⛄', 85, 470)
  ctx.font = `44px ${EMOJI_FONT}`
  ctx.fillText('🦌', 525, 480)

  ctx.font = '800 34px Georgia, "Times New Roman", serif'
  ctx.fillStyle = '#fef3c7'
  ctx.fillText("Season's Greetings", 300, 568)
}

function solvedTiles(n: number) {
  return [...Array.from({ length: n * n - 1 }, (_, i) => i + 1), 0]
}

function neighbors(pos: number, n: number) {
  const r = Math.floor(pos / n)
  const c = pos % n
  const out: number[] = []
  if (r > 0) out.push(pos - n)
  if (r < n - 1) out.push(pos + n)
  if (c > 0) out.push(pos - 1)
  if (c < n - 1) out.push(pos + 1)
  return out
}

/** Shuffles by making random legal moves from the solved state, so it's always solvable. */
function scramble(n: number, steps: number) {
  const tiles = solvedTiles(n)
  let empty = tiles.length - 1
  let previous = -1
  for (let i = 0; i < steps; i++) {
    const options = neighbors(empty, n).filter((p) => p !== previous)
    const pick = options[Math.floor(Math.random() * options.length)]
    ;[tiles[empty], tiles[pick]] = [tiles[pick], tiles[empty]]
    previous = empty
    empty = pick
  }
  return tiles
}

function tileDistance(tiles: number[], size: number) {
  return tiles.reduce((distance, tile, index) => {
    if (tile === 0) return distance
    const home = tile - 1
    return distance + Math.abs(index % size - home % size) + Math.abs(Math.floor(index / size) - Math.floor(home / size))
  }, 0)
}

function shuffledTiles({ size, steps, distance }: Puzzle) {
  let best = scramble(size, steps)
  let bestDistance = tileDistance(best, size)
  // Every move changes the total tile distance by one. Reject scrambles that
  // wander back near the solution so later pictures reliably ask for more moves.
  for (let attempt = 0; attempt < 48 && bestDistance < distance; attempt++) {
    const next = scramble(size, steps)
    const nextDistance = tileDistance(next, size)
    if (nextDistance > bestDistance) {
      best = next
      bestDistance = nextDistance
    }
  }
  return bestDistance === 0 ? scramble(size, 1) : best
}

function isSolved(tiles: number[]) {
  return tiles.every((t, i) => (i === tiles.length - 1 ? t === 0 : t === i + 1))
}

/** One tile: paints its slice of the picture at the size it is shown, so it stays sharp. */
function TileCanvas({ value, puzzle }: { value: number; puzzle: Puzzle }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const paint = useCallback(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = prepareCanvas(canvas, PICTURE, PICTURE)
    if (!ctx) return
    const n = puzzle.size
    const picture = getPicture(puzzle.id, canvas.width * n)
    const slice = picture.width / n
    const home = value - 1
    ctx.drawImage(picture, (home % n) * slice, Math.floor(home / n) * slice, slice, slice, 0, 0, PICTURE, PICTURE)
  }, [value, puzzle])
  useRedrawOnResize(ref, paint)
  return <canvas ref={ref} className="block h-full w-full" />
}

function PicturePreview({ puzzle, className }: { puzzle: Puzzle; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useRedrawOnResize(ref, () => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = prepareCanvas(canvas, PICTURE, PICTURE)
    ctx?.drawImage(getPicture(puzzle.id, canvas.width), 0, 0, PICTURE, PICTURE)
  })
  return <canvas ref={ref} className={className} aria-hidden="true" />
}

const bestId = (puzzle: Puzzle) => `slidePuzzle:${puzzle.id === 'tree' ? puzzle.size : puzzle.id}`

export default function SlidePuzzle() {
  const [index, setIndex] = useState(0)
  const puzzle = PUZZLES[index]
  const { size } = puzzle
  const [tiles, setTiles] = useState<number[]>(() => shuffledTiles(PUZZLES[0]))
  const [moves, setMoves] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [started, setStarted] = useState(false)
  const [solved, setSolved] = useState(false)
  const [best, setBest] = useState(() => readBest(bestId(PUZZLES[0]), 1))
  const [newBest, setNewBest] = useState(false)

  function newPuzzle(nextIndex: number) {
    const next = PUZZLES[nextIndex]
    setIndex(nextIndex)
    setTiles(shuffledTiles(next))
    setMoves(0)
    setSeconds(0)
    setStarted(false)
    setSolved(false)
    setNewBest(false)
    setBest(readBest(bestId(next), 1))
  }

  // Free the drawn pictures when leaving the game, so no canvas memory stays
  // behind on work screens.
  useEffect(() => () => pictureCache.clear(), [])

  useEffect(() => {
    if (!started || solved) return
    const id = window.setInterval(() => {
      if (!document.hidden) setSeconds((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [started, solved])

  function moveTileAt(pos: number) {
    if (solved) return
    const empty = tiles.indexOf(0)
    if (pos < 0 || pos >= tiles.length || !neighbors(empty, size).includes(pos)) return
    const next = [...tiles]
    ;[next[empty], next[pos]] = [next[pos], next[empty]]
    const nextMoves = moves + 1
    setTiles(next)
    setMoves(nextMoves)
    if (!started) setStarted(true)
    if (isSolved(next)) {
      setSolved(true)
      const isBest = saveBestIfBetter(bestId(puzzle), nextMoves, true)
      setNewBest(isBest)
      if (isBest) setBest(nextMoves)
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const empty = tiles.indexOf(0)
    const col = empty % size
    let target = -1
    // arrow = direction the tile moves (into the empty space)
    if (e.key === 'ArrowLeft' && col < size - 1) target = empty + 1
    else if (e.key === 'ArrowRight' && col > 0) target = empty - 1
    else if (e.key === 'ArrowUp') target = empty + size
    else if (e.key === 'ArrowDown') target = empty - size
    else return
    e.preventDefault()
    moveTileAt(target)
  }

  const cell = 100 / size

  return (
    <GameShell
      emoji="🧩"
      title="Slide Puzzle"
      subtitle="Holiday Corner · put the holiday picture back together."
      aside={
        <>
          <HowTo
            items={[
              'Click a tile next to the empty space to slide it.',
              'Or click the board and use the arrow keys.',
              'Rebuild the picture in as few moves as you can.',
            ]}
          />
          <div>
            <h3 className="mb-2 font-bold text-neutral-a">The picture</h3>
            <PicturePreview key={puzzle.id} puzzle={puzzle} className="block aspect-square w-full rounded-lg border border-neutral-e" />
          </div>
          <BestNote ranked={false} text={best != null ? `Best: ${best} moves.` : 'No best score yet for this picture.'} />
        </>
      }
    >
      <div className="slide-panel mx-auto max-w-[560px] lg:max-w-[640px]">
        <div role="group" aria-label="Choose a puzzle picture" className="mb-2 grid grid-cols-6 gap-1 rounded-xl border border-neutral-e bg-white p-1.5 sm:gap-2 sm:p-2">
          {PUZZLES.map((picture, position) => (
            <button
              key={picture.id}
              type="button"
              aria-label={picture.name}
              aria-pressed={position === index}
              title={picture.name}
              onClick={() => { if (position !== index) newPuzzle(position) }}
              className="relative min-h-10 min-w-0 overflow-hidden rounded-md border-2 border-transparent bg-[#0b1d3a] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-a aria-pressed:border-amber-400 aria-pressed:ring-1 aria-pressed:ring-amber-500"
            >
              <PicturePreview puzzle={picture} className="block aspect-square w-full object-cover" />
            </button>
          ))}
        </div>
        <HudBar>
          <span className="font-semibold text-neutral-a">
            Moves <span className="ml-1 tabular-nums text-primary-a">{moves}</span>
          </span>
          <span className="font-semibold tabular-nums text-neutral-a">⏱ {formatClock(seconds)}</span>
          <button type="button" onClick={() => newPuzzle(index)} className="inline-flex min-h-9 items-center gap-1 rounded px-2 py-1 text-neutral-c hover:bg-neutral-g">
            <RotateCcw className="h-4 w-4" /> Shuffle
          </button>
        </HudBar>

        <div className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl bg-[#0b1d3a]">
          <div
            tabIndex={0}
            onKeyDown={onKeyDown}
            aria-label="Slide puzzle board. Use arrow keys to slide tiles."
            className="relative col-start-1 row-start-1 aspect-square self-center border-4 border-[#0b1d3a] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-a/40"
          >
            {tiles.map((value, pos) => {
              if (value === 0) return null
              const r = Math.floor(pos / size)
              const c = pos % size
              return (
                <button
                  key={`${puzzle.id}-${value}`}
                  type="button"
                  tabIndex={-1}
                  onClick={() => moveTileAt(pos)}
                  aria-label={`Tile in row ${r + 1}, column ${c + 1}`}
                  className="absolute p-[2px] transition-[left,top] duration-150 ease-out"
                  style={{ width: `${cell}%`, height: `${cell}%`, left: `${c * cell}%`, top: `${r * cell}%` }}
                >
                  <span className="relative block h-full w-full overflow-hidden rounded-md shadow-sm ring-1 ring-white/20 hover:brightness-110">
                    <TileCanvas value={value} puzzle={puzzle} />
                  </span>
                </button>
              )
            })}
          </div>

          {solved && (
            <Overlay>
              <p className="text-3xl">{newBest ? '🏆' : '🌟'}</p>
              <h2 className="mt-1 text-lg font-bold text-neutral-a">{newBest ? 'New best score!' : 'Picture complete!'}</h2>
              <p className="mt-2 text-sm text-neutral-c">
                <b className="text-2xl text-primary-a">{moves}</b> moves in <b>{formatClock(seconds)}</b>
              </p>
              {best != null && (
                <p className="text-xs text-neutral-c">
                  Your best: {best} moves
                </p>
              )}
              <GameResultActions onReplay={() => newPuzzle(index)}>
                {index + 1 < PUZZLES.length && (
                  <SecondaryButton onClick={() => newPuzzle(index + 1)}>Next puzzle <ArrowRight size={16} aria-hidden="true" /></SecondaryButton>
                )}
              </GameResultActions>
            </Overlay>
          )}
        </div>
      </div>
    </GameShell>
  )
}
