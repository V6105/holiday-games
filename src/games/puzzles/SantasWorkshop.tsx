import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Box, Paintbrush, Scissors, Undo2 } from 'lucide-react'
import PuzzleGame, { PuzzleMessage } from './PuzzleGame'

const stations = ['Cutting', 'Painting', 'Shipping'] as const
type Station = 0 | 1 | 2
type Operation = readonly [station: Station, hours: number]
type Order = { name: string; due: number; steps: readonly Operation[] }
type Workshop = {
  id: string; title: string; hint: string; hours: number; orders: Order[];
  blocked: { station: Station; hour: number }[];
}
type Placement = { order: number; step: number; start: number }

/** True while the timeline is wider than its box and not scrolled to the end. */
function useMoreToTheRight(hours: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const update = () => setMore(box.scrollLeft + box.clientWidth < box.scrollWidth - 4)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    box.addEventListener('scroll', update, { passive: true })
    return () => { observer.disconnect(); box.removeEventListener('scroll', update) }
  }, [hours])
  return [ref, more] as const
}

export const workshopLevels: Workshop[] = [
  {
    id: 'first-shift', title: 'First Shift', hint: 'Start the train at hour 0. Use the cutting station for the bear as soon as the train moves to painting.',
    hours: 10, blocked: [],
    orders: [
      { name: 'Train', due: 7, steps: [[0, 2], [1, 2], [2, 1]] },
      { name: 'Bear', due: 8, steps: [[0, 1], [1, 2], [2, 1]] },
      { name: 'Kite', due: 10, steps: [[0, 1], [1, 1], [2, 2]] },
    ],
  },
  {
    id: 'maintenance', title: 'Maintenance Break', hint: 'The drum has the earliest deadline. Ship it at hour 3, before the shipping station closes for maintenance.',
    hours: 12, blocked: [{ station: 1, hour: 4 }, { station: 2, hour: 4 }, { station: 0, hour: 6 }],
    orders: [
      { name: 'Train', due: 8, steps: [[0, 2], [1, 2], [2, 2]] },
      { name: 'Bear', due: 10, steps: [[0, 1], [1, 2], [2, 1]] },
      { name: 'Kite', due: 10, steps: [[1, 2], [0, 2], [2, 1]] },
      { name: 'Drum', due: 5, steps: [[0, 1], [2, 1]] },
    ],
  },
  {
    id: 'last-flight', title: 'The Last Flight', hint: 'Paint the kite at hour 0 while the train is being cut. Find a shipping slot for the kite before the train takes two hours.',
    hours: 14, blocked: [{ station: 1, hour: 5 }, { station: 0, hour: 9 }, { station: 2, hour: 6 }],
    orders: [
      { name: 'Train', due: 9, steps: [[0, 3], [1, 2], [2, 2]] },
      { name: 'Kite', due: 6, steps: [[1, 2], [0, 1], [2, 1]] },
      { name: 'Bear', due: 12, steps: [[0, 2], [1, 2], [2, 1]] },
      { name: 'Sled', due: 13, steps: [[0, 2], [1, 1], [2, 2]] },
      { name: 'Drum', due: 14, steps: [[1, 1], [0, 1], [2, 1]] },
    ],
  },
]

function operation(level: Workshop, placement: Placement) {
  return level.orders[placement.order].steps[placement.step]
}

export function placementIssue(level: Workshop, placed: Placement[], trial: Placement, station: Station) {
  const order = level.orders[trial.order]
  const [requiredStation, duration] = operation(level, trial)
  const end = trial.start + duration
  const previous = placed.find((item) => item.order === trial.order && item.step === trial.step - 1)
  if (requiredStation !== station) return `This step uses ${stations[requiredStation]}.`
  if (trial.step > 0 && (!previous || previous.start + operation(level, previous)[1] > trial.start)) return 'Schedule this order’s previous step first and let it finish before this one starts.'
  if (end > order.due) return `This step would run past the deadline at hour ${order.due}.`
  if (level.blocked.some(({ station: blockedStation, hour }) => station === blockedStation && trial.start <= hour && hour < end)) return 'This operation overlaps a maintenance hour.'
  if (placed.some((item) => {
    const [otherStation, otherDuration] = operation(level, item)
    return station === otherStation && trial.start < item.start + otherDuration && item.start < end
  })) return 'This operation overlaps another job at that station.'
  return ''
}

const orderColors = ['#ffd2a6', '#a3eee6', '#f6b6d1', '#c4b9ff', '#f7e88c']
const stationIcons = [Scissors, Paintbrush, Box]

function WorkshopBoard({ level, onSolved, solved }: { level: Workshop; onSolved: () => void; solved: boolean }) {
  const [timelineRef, moreHours] = useMoreToTheRight(level.hours)
  const [history, setHistory] = useState<Placement[][]>([[]])
  const [selected, setSelected] = useState(0)
  const [message, setMessage] = useState('')
  const placed = history[history.length - 1]
  const remaining = level.orders.map((order, index) => order.steps.findIndex((_, step) => !placed.some((item) => item.order === index && item.step === step)))
  const step = remaining[selected]

  function schedule(station: Station, hour: number) {
    const booking = placed.find((job) => {
      const [at, duration] = operation(level, job)
      return station === at && job.start <= hour && hour < job.start + duration
    })
    if (booking) {
      setHistory([...history, placed.filter((job) => job.order !== booking.order || job.step < booking.step)])
      setSelected(booking.order)
      setMessage('Removed that step and any later steps from the same order.')
      return
    }
    if (step < 0) {
      setMessage('Choose an order with an unscheduled step.')
      return
    }
    const trial = { order: selected, step, start: hour }
    const issue = placementIssue(level, placed, trial, station)
    setMessage(issue)
    if (issue) return
    setHistory([...history, [...placed, trial]])
    if (level.orders.every((order, index) => index === selected ? step === order.steps.length - 1 : remaining[index] < 0)) onSolved()
    else if (step === level.orders[selected].steps.length - 1) setSelected(remaining.findIndex((value, index) => index !== selected && value >= 0))
  }

  return <>
    <div className="puzzle-controls">
      <p className="puzzle-stat">{remaining.filter((value) => value < 0).length} / {level.orders.length} orders scheduled</p>
      <button type="button" className="puzzle-button" disabled={solved || history.length < 2} onClick={() => { setHistory(history.slice(0, -1)); setMessage('') }}><Undo2 size={16} /> Undo</button>
    </div>
    <div className="workshop-orders" aria-label="Order tickets">
      {level.orders.map((order, index) => {
        const next = order.steps[remaining[index]]
        return <button type="button" key={order.name} className="puzzle-button workshop-order" style={{ '--ticket': orderColors[index] } as CSSProperties}
          aria-pressed={selected === index} disabled={!next || solved} onClick={() => { setSelected(index); setMessage('') }}>
          <strong>{order.name} · due {order.due}</strong>
          <span>{next ? `${stations[next[0]]} · ${next[1]} h` : 'Scheduled'}</span>
        </button>
      })}
    </div>
    <div ref={timelineRef} className="puzzle-scroll workshop-scroll" data-more={moreHours} tabIndex={0} aria-label="Scrollable production timeline">
      <div className="workshop-timeline" style={{ '--hours': level.hours } as CSSProperties}>
        <div className="workshop-axis"><span>Hour</span>{Array.from({ length: level.hours }, (_, hour) => <span key={hour}>{hour}</span>)}</div>
        {stations.map((station, index) => {
          const Icon = stationIcons[index]
          return <div key={station} className="workshop-track">
            <div><Icon size={17} />{station}</div>
            {Array.from({ length: level.hours }, (_, hour) => {
              const job = placed.find((item) => {
                const [at, duration] = operation(level, item)
                return at === index && item.start <= hour && hour < item.start + duration
              })
              const maintenance = level.blocked.some((slot) => slot.station === index && slot.hour === hour)
              const name = job ? level.orders[job.order].name : ''
              return <button type="button" className="workshop-slot" key={hour} disabled={solved || maintenance}
                data-maintenance={maintenance} data-booked={!!job}
                style={job ? { '--ticket': orderColors[job.order] } as CSSProperties : undefined}
                aria-label={`${station}, hour ${hour}, ${name || (maintenance ? 'maintenance' : 'open')}`}
                onClick={() => schedule(index as Station, hour)}
              >{name.slice(0, 2) || (maintenance ? '×' : '')}</button>
            })}
          </div>
        })}
      </div>
    </div>
    {moreHours && <p className="workshop-scroll-hint" aria-hidden="true">Swipe sideways for all {level.hours} hours →</p>}
    <PuzzleMessage>{solved ? 'Every order is scheduled before its deadline.' : message || 'Choose an order and book the starting hour of its next step. Hatched hours are closed.'}</PuzzleMessage>
  </>
}

export default function SantasWorkshop() {
  return <PuzzleGame slug="santas-workshop" levels={workshopLevels}
    rules={['Choose an order, then pick the starting hour for its next step on the correct station.', 'A station can handle one job at a time. Steps run in order and cannot overlap maintenance.', 'Finish every order by its deadline. Tap a booked slot to remove that step and its dependent steps.']}
    render={(level, onSolved, solved) => <WorkshopBoard level={level} solved={solved} onSolved={onSolved} />}
  />
}
