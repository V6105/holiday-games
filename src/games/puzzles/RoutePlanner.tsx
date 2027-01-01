import { useState, type CSSProperties } from 'react'
import { Flag, Fuel, Gift, Home, Snowflake, Undo2 } from 'lucide-react'
import PuzzleGame, { PuzzleMessage } from './PuzzleGame'

type Stop = { cell: number; name: string; due: number }
type RouteLevel = {
  id: string; title: string; hint: string; roads: string[];
  stops: Stop[]; fuel: number; oneWay?: { from: number; to: number }[];
}
export const routeLevels: RouteLevel[] = [
  {
    id: 'village', title: 'Snowfall Village', hint: 'Deliver to Pine first by heading east, then look for the open east corridor.',
    roads: ['S..#', '.#..', '....', '..#.'], fuel: 12,
    stops: [{ cell: 2, name: 'Pine', due: 3 }, { cell: 11, name: 'Ivy', due: 8 }, { cell: 12, name: 'Holly', due: 11 }],
  },
  {
    id: 'mountain', title: 'Mountain Pass', hint: 'Finish the high ridge before heading down the west edge. Ice costs two fuel.',
    roads: ['S~...', '.#.#.', '.~...', '..#..', '.....'], fuel: 18,
    stops: [{ cell: 4, name: 'Ivy', due: 5 }, { cell: 10, name: 'Holly', due: 12 }, { cell: 23, name: 'Pine', due: 18 }],
    oneWay: [{ from: 14, to: 13 }, { from: 12, to: 11 }],
  },
  {
    id: 'midnight', title: 'Midnight Delivery', hint: 'Use the southern crossing for Holly after the two eastern deliveries.',
    roads: ['S...#', '.#~..', '.#.#.', '...~.', '.#...'], fuel: 20,
    stops: [{ cell: 9, name: 'Snow', due: 6 }, { cell: 19, name: 'Pine', due: 10 }, { cell: 20, name: 'Holly', due: 16 }, { cell: 22, name: 'Ivy', due: 20 }],
    oneWay: [{ from: 19, to: 18 }, { from: 18, to: 17 }, { from: 22, to: 23 }],
  },
]

export function routeMove(level: RouteLevel, from: number, to: number) {
  const cols = level.roads[0].length
  const x = to % cols
  const y = Math.floor(to / cols)
  const tile = level.roads[y]?.[x]
  if (!tile || tile === '#' || Math.abs(x - from % cols) + Math.abs(y - Math.floor(from / cols)) !== 1) return 0
  if (level.oneWay?.some((road) => road.from === to && road.to === from)) return 0
  return tile === '~' ? 2 : 1
}

type Trip = { cell: number; used: number; delivered: number[] }

function RouteBoard({ level, solved, onSolved }: { level: RouteLevel; solved: boolean; onSolved: () => void }) {
  const [visits, setVisits] = useState<Trip[]>([{ cell: 0, used: 0, delivered: [] }])
  const [notice, setNotice] = useState('')
  const current = visits[visits.length - 1]
  const cols = level.roads[0].length
  const visited = new Set(visits.map(({ cell }) => cell))
  const nextStops = level.stops.filter((stop) => !current.delivered.includes(stop.cell))

  function move(cell: number) {
    const cost = routeMove(level, current.cell, cell)
    if (!cost || solved) return
    const used = current.used + cost
    if (used > level.fuel || nextStops.some((stop) => stop.due < used)) {
      setNotice('That move would run out of fuel or miss a deadline. Try a different road or undo a step.')
      return
    }
    const delivered = nextStops.some((stop) => stop.cell === cell) ? [...current.delivered, cell] : current.delivered
    setVisits([...visits, { cell, used, delivered }])
    setNotice('')
    if (delivered.length === level.stops.length) onSolved()
  }

  return <>
    <div className="puzzle-controls">
      <p className="puzzle-stat">⏱ Time {current.used} · <Fuel size={16} className="inline" /> Fuel {level.fuel - current.used}</p>
      <button type="button" className="puzzle-button" disabled={solved || visits.length === 1} onClick={() => { setVisits(visits.slice(0, -1)); setNotice('') }}>
        <Undo2 size={17} /> Undo step
      </button>
    </div>
    <div className="puzzle-board route-board" style={{ '--cols': cols } as CSSProperties} aria-label="Delivery map">
      {level.roads.join('').split('').map((tile, cell) => {
        const house = level.stops.find((stop) => stop.cell === cell)
        const delivered = current.delivered.includes(cell)
        const here = current.cell === cell
        const label = house ? `${house.name}, ${delivered ? 'delivered' : `due by ${house.due}`}` : !cell ? 'Depot' : { '#': 'Blocked', '~': 'Ice', '.': 'Road' }[tile]
        const arrows = level.oneWay?.filter((road) => road.from === cell).map(({ to }) => ({ 1: '→', [-1]: '←', [cols]: '↓', [-cols]: '↑' }[to - cell]))
        return <button type="button" key={cell} className="puzzle-cell route-cell" data-terrain={tile} data-current={here} data-delivered={delivered} data-visited={visited.has(cell)}
          disabled={solved || routeMove(level, current.cell, cell) === 0}
          aria-label={`Row ${Math.floor(cell / cols) + 1}, column ${cell % cols + 1}, ${label}${here ? ', current position' : ''}`}
          onClick={() => move(cell)}
        >
          {here ? <span aria-hidden="true">🛷</span> : house ? delivered ? <Gift /> : <Home /> : tile === '#' ? <Snowflake /> : !cell ? <Flag /> : null}
          {visited.has(cell) && !here && !house && cell !== 0 && <span className="route-trail" aria-hidden="true" />}
          {arrows?.length ? <small className="route-arrow" aria-hidden="true">{arrows.join('')}</small> : null}
          {house && <small className="route-due" aria-hidden="true">{house.due}</small>}
        </button>
      })}
    </div>
    <div className="puzzle-levels">{level.stops.map((stop) => (
      <span key={stop.cell} className="route-ticket">{stop.name} · {current.delivered.includes(stop.cell) ? 'Delivered' : `due ${stop.due}`}</span>
    ))}</div>
    <PuzzleMessage>{solved ? 'All gifts delivered before their deadlines.' : notice || 'Highlighted squares are available roads. Ice takes two time and fuel.'}</PuzzleMessage>
  </>
}

export default function RoutePlanner() {
  return <PuzzleGame slug="route-planner" levels={routeLevels}
    rules={['Move from the depot along adjacent roads. Follow one-way arrows on marked roads.', 'A road uses one time and fuel. Ice uses two. Houses receive their gift when you arrive.', 'Deliver to every house by its deadline. You can undo a move and try a different route.']}
    render={(level, onSolved, solved) => <RouteBoard level={level} solved={solved} onSolved={onSolved} />}
  />
}
