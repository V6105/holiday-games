import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Download, Eraser, Lightbulb, LightbulbOff, Trash2, Undo2 } from 'lucide-react'
import {
  EMOJI_FONT,
  GameResultActions,
  GameShell,
  SecondaryButton,
  prepareCanvas,
  toCanvasPoint,
  useAnimationLoop,
  usePauseWhenHidden,
  useRedrawOnResize,
} from './shared'
import { getPlayer } from './player'

// Decorate the Tree: no score, just fun. Pick a decoration, click the tree to
// place it, drag to move it, then download the picture. The design is kept in
// this browser only; the download is made locally (nothing is uploaded).

const W = 640
const H = 600
const MAX_ITEMS = 300
const STORAGE_PREFIX = 'holiday:decorateTree:design:'

type Tool =
  | { id: string; label: string; kind: 'ball'; color: string }
  | { id: string; label: string; kind: 'light' }
  | { id: string; label: string; kind: 'emoji'; glyph: string }

const BAUBLES: Tool[] = [
  { id: 'ball-red', label: 'Red ball', kind: 'ball', color: '#ef4444' },
  { id: 'ball-gold', label: 'Gold ball', kind: 'ball', color: '#eab308' },
  { id: 'ball-blue', label: 'Blue ball', kind: 'ball', color: '#3b82f6' },
  { id: 'ball-purple', label: 'Purple ball', kind: 'ball', color: '#a855f7' },
  { id: 'ball-silver', label: 'Silver ball', kind: 'ball', color: '#cbd5e1' },
  { id: 'ball-emerald', label: 'Emerald ball', kind: 'ball', color: '#10b981' },
  { id: 'ball-rose', label: 'Rose ball', kind: 'ball', color: '#f472b6' },
  { id: 'ball-ice', label: 'Ice blue ball', kind: 'ball', color: '#67e8f9' },
  { id: 'ball-copper', label: 'Copper ball', kind: 'ball', color: '#fb923c' },
  { id: 'ball-plum', label: 'Plum ball', kind: 'ball', color: '#c026d3' },
]

const ORNAMENTS: Tool[] = [
  { id: 'lights', label: 'Lights', kind: 'light' },
  { id: 'star', label: 'Star', kind: 'emoji', glyph: '⭐' },
  { id: 'bell', label: 'Bell', kind: 'emoji', glyph: '🔔' },
  { id: 'candy', label: 'Candy', kind: 'emoji', glyph: '🍬' },
  { id: 'bow', label: 'Bow', kind: 'emoji', glyph: '🎀' },
  { id: 'sock', label: 'Stocking', kind: 'emoji', glyph: '🧦' },
  { id: 'lollipop', label: 'Lollipop', kind: 'emoji', glyph: '🍭' },
  { id: 'candle', label: 'Candle', kind: 'emoji', glyph: '🕯️' },
  { id: 'gem', label: 'Crystal', kind: 'emoji', glyph: '💎' },
  { id: 'moon', label: 'Crescent moon', kind: 'emoji', glyph: '🌙' },
  { id: 'sparkles', label: 'Sparkles', kind: 'emoji', glyph: '✨' },
  { id: 'heart', label: 'Heart', kind: 'emoji', glyph: '❤️' },
]

const WINTER: Tool[] = [
  { id: 'flake', label: 'Snowflake', kind: 'emoji', glyph: '❄️' },
  { id: 'cookie', label: 'Cookie', kind: 'emoji', glyph: '🍪' },
  { id: 'gift', label: 'Gift', kind: 'emoji', glyph: '🎁' },
  { id: 'deer', label: 'Reindeer', kind: 'emoji', glyph: '🦌' },
  { id: 'snowman', label: 'Snowman', kind: 'emoji', glyph: '⛄' },
  { id: 'santa', label: 'Santa', kind: 'emoji', glyph: '🎅' },
  { id: 'mrs-claus', label: 'Mrs. Claus', kind: 'emoji', glyph: '🤶' },
  { id: 'penguin', label: 'Penguin', kind: 'emoji', glyph: '🐧' },
  { id: 'teddy', label: 'Teddy bear', kind: 'emoji', glyph: '🧸' },
  { id: 'sled', label: 'Sled', kind: 'emoji', glyph: '🛷' },
  { id: 'mittens', label: 'Mittens', kind: 'emoji', glyph: '🧤' },
  { id: 'cocoa', label: 'Hot cocoa', kind: 'emoji', glyph: '☕' },
]
const DECORATION_GROUPS = { Baubles: BAUBLES, Ornaments: ORNAMENTS, Winter: WINTER }
type DecorationGroup = keyof typeof DECORATION_GROUPS
const TOOL_BY_ID = new Map([...BAUBLES, ...ORNAMENTS, ...WINTER].map((t) => [t.id, t]))
const LIGHT_COLORS = ['#fde047', '#f87171', '#60a5fa', '#4ade80', '#f0abfc']
const SIZES = [
  { label: 'S', scale: 0.75 },
  { label: 'M', scale: 1 },
  { label: 'L', scale: 1.4 },
]

type Item = { tool: string; x: number; y: number; scale: number; hue: number }

function storageKey() {
  return `${STORAGE_PREFIX}${getPlayer()}`
}

/** Loads a saved design, accepting only well-formed items (stored data is never trusted). */
function loadDesign(): Item[] {
  try {
    const raw = localStorage.getItem(storageKey())
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (it): it is Item =>
          !!it &&
          typeof it === 'object' &&
          TOOL_BY_ID.has((it as Item).tool) &&
          [it.x, it.y, it.scale, it.hue].every((n) => typeof n === 'number' && Number.isFinite(n)),
      )
      .slice(0, MAX_ITEMS)
      .map((it) => ({
        tool: it.tool,
        x: Math.max(0, Math.min(W, it.x)),
        y: Math.max(0, Math.min(H, it.y)),
        scale: Math.max(0.5, Math.min(2, it.scale)),
        hue: Math.abs(Math.floor(it.hue)) % LIGHT_COLORS.length,
      }))
  } catch {
    return []
  }
}

function saveDesign(items: Item[]) {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(items))
  } catch {
    // Storage full or blocked: the design just isn't remembered.
  }
}

function itemRadius(item: Item) {
  const tool = TOOL_BY_ID.get(item.tool)
  if (!tool) return 0
  return (tool.kind === 'light' ? 9 : tool.kind === 'ball' ? 17 : 20) * item.scale
}

// fixed background stars/snow so the scene looks the same every time
const SKY_DOTS = Array.from({ length: 80 }, (_, i) => ({
  x: (i * 197) % W,
  y: (i * 89) % (H - 120),
  r: 0.8 + ((i * 13) % 10) / 6,
}))

function drawScene(ctx: CanvasRenderingContext2D, items: Item[], t: number, lightsOn: boolean) {
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#0b1d3a')
  sky.addColorStop(1, '#27466e')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  for (const d of SKY_DOTS) {
    ctx.beginPath()
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#eef4fa'
  ctx.beginPath()
  ctx.ellipse(W / 2, H - 20, W * 0.7, 70, 0, 0, Math.PI * 2)
  ctx.fill()

  // tree
  ctx.fillStyle = '#78350f'
  ctx.fillRect(W / 2 - 26, 470, 52, 70)
  const layers = [
    { top: 70, base: 230, half: 120 },
    { top: 150, base: 360, half: 185 },
    { top: 250, base: 490, half: 250 },
  ]
  for (const l of layers) {
    ctx.fillStyle = '#166534'
    ctx.beginPath()
    ctx.moveTo(W / 2, l.top)
    ctx.lineTo(W / 2 + l.half, l.base)
    ctx.lineTo(W / 2 - l.half, l.base)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#15803d'
    ctx.beginPath()
    ctx.moveTo(W / 2, l.top)
    ctx.lineTo(W / 2 + l.half, l.base)
    ctx.lineTo(W / 2, l.base)
    ctx.closePath()
    ctx.fill()
  }

  // decorations
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  items.forEach((item, i) => {
    const tool = TOOL_BY_ID.get(item.tool)
    if (!tool) return
    const s = item.scale
    if (tool.kind === 'ball') {
      const r = 15 * s
      const g = ctx.createRadialGradient(item.x - r * 0.35, item.y - r * 0.35, r * 0.1, item.x, item.y, r)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.3, tool.color)
      g.addColorStop(1, tool.color)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(item.x, item.y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#d4d4d8'
      ctx.fillRect(item.x - r * 0.25, item.y - r - 4 * s, r * 0.5, 5 * s)
    } else if (tool.kind === 'light') {
      const color = LIGHT_COLORS[item.hue % LIGHT_COLORS.length]
      const a = lightsOn ? 0.45 + 0.55 * Math.abs(Math.sin(t / 380 + i * 1.3)) : 0.9
      ctx.save()
      ctx.globalAlpha = a
      ctx.shadowColor = color
      ctx.shadowBlur = lightsOn ? 14 : 0
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(item.x, item.y, 5.5 * s, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    } else {
      ctx.font = `${Math.round(34 * s)}px ${EMOJI_FONT}`
      ctx.fillText(tool.glyph, item.x, item.y)
    }
  })

  ctx.font = '700 26px Georgia, "Times New Roman", serif'
  ctx.fillStyle = '#7f1d1d'
  ctx.fillText("Season's Greetings", W / 2, H - 22)
}

export default function DecorateTree() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const downloadResultRef = useRef<HTMLElement>(null)
  const [items, setItems] = useState<Item[]>(loadDesign)
  const [toolId, setToolId] = useState<string>('ball-red')
  const [group, setGroup] = useState<DecorationGroup>('Baubles')
  const [sizeIndex, setSizeIndex] = useState(1)
  const [lightsOn, setLightsOn] = useState(true)
  const [tabVisible, setTabVisible] = useState(true)
  const [exportStarted, setExportStarted] = useState(false)
  const undoRef = useRef<Item[][]>([])
  const dragRef = useRef<{ index: number; dx: number; dy: number; moved: boolean } | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const hueRef = useRef(0)
  const selectedLabel = toolId === 'eraser' ? 'Eraser' : TOOL_BY_ID.get(toolId)?.label
  const decorations = DECORATION_GROUPS[group]

  const render = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas && prepareCanvas(canvas, W, H)
    if (ctx) drawScene(ctx, itemsRef.current, performance.now(), lightsOn)
  }, [lightsOn])
  useRedrawOnResize(canvasRef, render)

  useEffect(() => {
    render()
    // While dragging, items change on every pointer move; save once on release instead.
    if (!dragRef.current) saveDesign(items)
  }, [items, render])

  useEffect(() => {
    downloadResultRef.current?.focus()
  }, [exportStarted])

  // Twinkle only while there are lights, they are switched on, and the tab is visible.
  const hasLights = items.some((it) => it.tool === 'lights')
  useAnimationLoop(() => render(), lightsOn && hasLights && tabVisible)
  usePauseWhenHidden(() => setTabVisible(false))
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) setTabVisible(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  function commit(next: Item[]) {
    undoRef.current = [...undoRef.current.slice(-49), itemsRef.current]
    setItems(next)
  }

  function hitIndex(x: number, y: number) {
    const list = itemsRef.current
    for (let i = list.length - 1; i >= 0; i--) {
      if (Math.hypot(list[i].x - x, list[i].y - y) <= itemRadius(list[i]) + 4) return i
    }
    return -1
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const p = toCanvasPoint(e, e.currentTarget, W, H)
    const index = hitIndex(p.x, p.y)
    if (toolId === 'eraser') {
      if (index >= 0) commit(itemsRef.current.filter((_, i) => i !== index))
      return
    }
    if (index >= 0) {
      e.currentTarget.setPointerCapture(e.pointerId)
      undoRef.current = [...undoRef.current.slice(-49), itemsRef.current]
      dragRef.current = { index, dx: itemsRef.current[index].x - p.x, dy: itemsRef.current[index].y - p.y, moved: false }
      return
    }
    if (itemsRef.current.length >= MAX_ITEMS) return
    const item: Item = { tool: toolId, x: p.x, y: p.y, scale: SIZES[sizeIndex].scale, hue: hueRef.current }
    hueRef.current = (hueRef.current + 1) % LIGHT_COLORS.length
    commit([...itemsRef.current, item])
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current
    if (!drag) return
    const p = toCanvasPoint(e, e.currentTarget, W, H)
    drag.moved = true
    const x = Math.max(0, Math.min(W, p.x + drag.dx))
    const y = Math.max(0, Math.min(H, p.y + drag.dy))
    setItems((list) => list.map((it, i) => (i === drag.index ? { ...it, x, y } : it)))
  }

  function onPointerUp() {
    const drag = dragRef.current
    dragRef.current = null
    if (drag?.moved) saveDesign(itemsRef.current)
    // a click on an item without moving it shouldn't leave an empty undo step
    if (drag && !drag.moved) undoRef.current = undoRef.current.slice(0, -1)
  }

  function undo() {
    const previous = undoRef.current.pop()
    if (previous) setItems(previous)
  }

  function clearAll() {
    if (itemsRef.current.length) commit([])
  }

  function download() {
    // Export at a fixed, sharp size regardless of how big the tree is on screen.
    const out = document.createElement('canvas')
    out.width = W * 2
    out.height = H * 2
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.scale(2, 2)
    drawScene(ctx, itemsRef.current, 0, false)
    out.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'my-holiday-tree.png'
      a.click()
      setExportStarted(true)
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }

  const toolButton = (id: string, label: string, content: ReactNode) => (
    <button
      key={id}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={toolId === id}
      onClick={() => setToolId(id)}
      className="tree-decoration-tool"
    >
      {content}
    </button>
  )

  return (
    <GameShell
      emoji="🎄"
      title="Decorate the Tree"
      subtitle="Holiday Corner · no score, just fun. Make it yours!"
      asideLabel="Decorations"
      aside={
        <>
          <section aria-labelledby="tree-decoration-heading" className="tree-decoration-picker">
            <h2 id="tree-decoration-heading" className="text-base font-bold text-neutral-a">Decorations</h2>
            <div role="group" aria-label="Decoration categories" className="tree-decoration-categories">
              {(Object.keys(DECORATION_GROUPS) as DecorationGroup[]).map((category) => (
                <button type="button" key={category} aria-pressed={category === group} onClick={() => setGroup(category)}>
                  {category}
                </button>
              ))}
            </div>
            <div role="group" aria-label={group} className="tree-decoration-grid">
              {decorations.map((tool) =>
                toolButton(
                  tool.id,
                  tool.label,
                  tool.kind === 'ball' ? (
                    <span className="h-5 w-5 rounded-full shadow-inner" style={{ background: `radial-gradient(circle at 35% 35%, #fff, ${tool.color} 45%)` }} />
                  ) : tool.kind === 'light' ? (
                    <span className="flex gap-0.5">
                      {LIGHT_COLORS.slice(0, 3).map((c) => (
                        <span key={c} className="h-2 w-2 rounded-full" style={{ background: c, boxShadow: `0 0 4px ${c}` }} />
                      ))}
                    </span>
                  ) : (
                    tool.glyph
                  ),
                ),
              )}
            </div>
            <div className="flex min-h-10 items-center justify-between gap-2">
              <p role="status" className="min-w-0 text-xs text-neutral-b">Selected <b>{selectedLabel}</b></p>
              {toolButton('eraser', 'Eraser', <Eraser className="h-5 w-5" />)}
            </div>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-e pt-3 text-sm">
            <span className="text-xs font-semibold text-neutral-c">Size</span>
            <div role="group" aria-label="Decoration size" className="inline-flex rounded-lg border border-neutral-e p-0.5">
              {SIZES.map((s, i) => (
                <button
                  key={s.label}
                  type="button"
                  aria-pressed={sizeIndex === i}
                  onClick={() => setSizeIndex(i)}
                  className={`min-h-9 min-w-10 rounded-md px-3 text-xs font-semibold ${sizeIndex === i ? 'bg-primary-a text-white' : 'text-neutral-b hover:bg-neutral-g'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-1 text-xs">
            <button type="button" onClick={undo} className="inline-flex min-h-9 items-center gap-1 rounded px-1.5 text-neutral-b hover:bg-neutral-g">
              <Undo2 className="h-4 w-4" /> Undo
            </button>
            <button type="button" onClick={clearAll} className="inline-flex min-h-9 items-center gap-1 rounded px-1.5 text-neutral-b hover:bg-neutral-g">
              <Trash2 className="h-4 w-4" /> Clear
            </button>
            <button type="button" onClick={() => setLightsOn((v) => !v)} className="inline-flex min-h-9 items-center gap-1 rounded px-1.5 text-neutral-b hover:bg-neutral-g">
              {lightsOn ? <LightbulbOff className="h-4 w-4" /> : <Lightbulb className="h-4 w-4" />} {lightsOn ? 'Stop twinkle' : 'Twinkle'}
            </button>
          </div>
          <button type="button" onClick={download} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary-a px-3 text-sm font-semibold text-white hover:opacity-90">
            <Download className="h-4 w-4" /> Download
          </button>
          <details className="border-t border-neutral-e pt-3 text-xs text-neutral-b">
            <summary className="cursor-pointer font-semibold">How to play</summary>
            <p className="mt-2">Pick a decoration and tap the tree to place it. Drag it to move it, or use the eraser to remove it.</p>
            <p className="mt-2">Your tree is saved in this browser. Download it to keep or share a picture.</p>
          </details>
        </>
      }
    >
      <div className="decorate-tree-panel mx-auto max-w-[640px]">
        {exportStarted && (
          <section ref={downloadResultRef} tabIndex={-1} aria-label="Tree download" className="mb-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
            <p role="status" className="font-bold text-emerald-900">Your tree download has started!</p>
            <p className="mt-1 text-sm text-neutral-c">Start a fresh tree or keep decorating this one.</p>
            <GameResultActions replayLabel="Start a new tree" onReplay={() => { clearAll(); setExportStarted(false) }}>
              <SecondaryButton onClick={() => setExportStarted(false)}>Keep decorating</SecondaryButton>
            </GameResultActions>
          </section>
        )}
        <div className="overflow-hidden rounded-xl border border-neutral-e bg-[#0b1d3a] shadow-sm">
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className={`block h-auto w-full touch-none select-none ${toolId === 'eraser' ? 'cursor-not-allowed' : 'cursor-copy'}`}
            style={{ aspectRatio: `${W} / ${H}` }}
            aria-label="Christmas tree to decorate"
          />
        </div>
        <p className="mt-2 text-center text-xs text-neutral-c">{items.length} decorations</p>
      </div>
    </GameShell>
  )
}
