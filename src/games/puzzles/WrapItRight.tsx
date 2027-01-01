import { useState, type CSSProperties } from 'react'
import { RotateCw, Undo2 } from 'lucide-react'
import PuzzleGame, { PuzzleMessage } from './PuzzleGame'

type Point = readonly [x: number, y: number]
type Layout = Record<string, number[]>
export const wrapLevels = [
  {
    id: 'stocking', title: 'The Stocking Box', hint: 'The large squares have few good placements. Place those first.',
    plan: ['AABBC', 'ADDBC', 'EDDFF', 'EE.FF'],
  },
  {
    id: 'winter', title: 'Winter Parcel', hint: 'Leave room for the narrow gift and work around the blocked corner.',
    plan: ['AAAB.', 'ACCBG', 'DCCBG', 'DDEGG', 'FFEEE'],
  },
  {
    id: 'express', title: 'Express Shipping', hint: 'Several gifts have the same area. Compare their shape against the irregular edges.',
    plan: ['AAA.BB', 'ACDDB.', 'CCDDEG', 'FCEEEG', 'FF.EGG'],
  },
]

function normalize(points: Point[]): Point[] {
  const left = Math.min(...points.map(([x]) => x))
  const top = Math.min(...points.map(([, y]) => y))
  return points.map(([x, y]) => [x - left, y - top])
}

export function piecesFrom(plan: string[]) {
  const pieces = new Map<string, Point[]>()
  plan.forEach((line, y) => [...line].forEach((id, x) => {
    if (id === '.') return
    pieces.set(id, [...(pieces.get(id) ?? []), [x, y]])
  }))
  return [...pieces].sort(([a], [b]) => a.localeCompare(b)).map(([id, points]) => ({ id, points: normalize(points) }))
}

export function rotateGift(points: Point[]) {
  return normalize(points.map(([x, y]) => [-y, x]))
}

export function giftAnchor(points: Point[]): Point {
  return points.reduce((anchor, point) =>
    point[1] < anchor[1] || (point[1] === anchor[1] && point[0] < anchor[0]) ? point : anchor,
  )
}

const colors = ['#ffaaa8', '#f8d08a', '#86d6e2', '#bda5f0', '#a7e0b7', '#f2afd3', '#ffbb99']

function PackBoard({ level, onSolved, solved }: { level: typeof wrapLevels[number]; onSolved: () => void; solved: boolean }) {
  const pieces = piecesFrom(level.plan)
  const width = level.plan[0].length
  const board = level.plan.join('')
  const [history, setHistory] = useState<Layout[]>([{}])
  const layout = history[history.length - 1]
  const [selection, setSelection] = useState(pieces[0].id)
  const [rotated, setRotated] = useState(pointsFor(pieces[0].id))
  const [message, setMessage] = useState('')
  const filled = board.split('').map((_, cell) => Object.keys(layout).find((id) => layout[id].includes(cell)))

  function pointsFor(id: string) { return pieces.find((piece) => piece.id === id)?.points ?? [] }
  function colorFor(id: string) { return colors[pieces.findIndex((piece) => piece.id === id)] }
  function pick(id: string) { setSelection(id); setRotated(pointsFor(id)); setMessage('') }

  function place(cell: number) {
    if (solved || board[cell] === '.') return
    const item = filled[cell]
    if (item) {
      const next = { ...layout }
      delete next[item]
      setHistory([...history, next])
      pick(item)
      return
    }
    if (!selection || layout[selection]) {
      setMessage('Select an unpacked gift first.')
      return
    }
    const [anchorX, anchorY] = giftAnchor(rotated)
    const x = cell % width - anchorX
    const y = Math.floor(cell / width) - anchorY
    const cells = rotated.map(([dx, dy]) => {
      const column = x + dx
      return column >= 0 && column < width ? (y + dy) * width + column : -1
    })
    if (cells.some((target) => !board[target] || board[target] === '.' || filled[target])) {
      setMessage('This gift overlaps another gift, a blocked slot, or the edge of the box.')
      return
    }
    const next = { ...layout, [selection]: cells }
    setHistory([...history, next])
    if (Object.keys(next).length === pieces.length) onSolved()
    else pick(pieces.find(({ id }) => !next[id])!.id)
  }

  return <>
    <div className="puzzle-controls">
      <p className="puzzle-stat">{Object.keys(layout).length} / {pieces.length} gifts packed</p>
      <div className="puzzle-levels">
        <button type="button" className="puzzle-button" disabled={solved} onClick={() => { setRotated(rotateGift(rotated)); setMessage('') }}><RotateCw size={16} /> Rotate {selection}</button>
        <button type="button" className="puzzle-button" disabled={solved || history.length < 2} onClick={() => {
          const previous = history[history.length - 2]
          setHistory(history.slice(0, -1))
          pick(pieces.find(({ id }) => !previous[id])!.id)
        }}><Undo2 size={16} /> Undo</button>
      </div>
    </div>
    <div className="pack-shelf" aria-label="Unpacked gifts">
      {pieces.map(({ id, points }) => {
        const shape = selection === id ? rotated : points
        const [anchorX, anchorY] = giftAnchor(shape)
        return <button type="button" key={id} className="puzzle-button pack-piece" aria-pressed={id === selection} disabled={solved || !!layout[id]} aria-label={`Gift ${id}`} onClick={() => pick(id)}>
          <span className="pack-mini" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${Math.max(...shape.map(([x]) => x)) + 1}, .56rem)`, '--piece': colorFor(id) } as CSSProperties}>
            {shape.map(([x, y]) => <i key={`${x},${y}`} data-anchor={x === anchorX && y === anchorY} style={{ gridArea: `${y + 1} / ${x + 1}` }} />)}
          </span>
          {id}
        </button>
      })}
    </div>
    <div className="puzzle-board pack-board" style={{ '--cols': width } as CSSProperties} aria-label="Gift box">
      {filled.map((id, cell) => (
        <button key={cell} type="button" className="puzzle-cell pack-cell" data-blocked={board[cell] === '.'} data-filled={!!id}
          disabled={board[cell] === '.' || solved} style={id ? { '--piece': colorFor(id) } as CSSProperties : undefined}
          aria-label={`Row ${Math.floor(cell / width) + 1}, column ${cell % width + 1}, ${id ? `gift ${id}` : board[cell] === '.' ? 'blocked' : 'empty'}`}
          onClick={() => place(cell)}
        >{id ?? ''}</button>
      ))}
    </div>
    <PuzzleMessage>{solved ? 'Every gift fits. Your parcel is ready to ship.' : message || `Gift ${selection} selected. Choose where its outlined square should go.`}</PuzzleMessage>
  </>
}

export default function WrapItRight() {
  return <PuzzleGame slug="wrap-it-right" levels={wrapLevels}
    rules={['Choose a lettered gift and rotate it to match the space.', 'Choose a square for the outlined tile in the piece preview. Tap a packed gift to take it out.', 'Fit every gift into the box without covering blocked squares.']}
    render={(level, onSolved, solved) => <PackBoard level={level} solved={solved} onSolved={onSolved} />}
  />
}
