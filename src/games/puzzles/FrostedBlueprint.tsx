import { Fragment, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Eraser, Pencil, Undo2, X } from 'lucide-react'
import PuzzleGame, { PuzzleMessage } from './PuzzleGame'

export const blueprintLevels = [
  {
    id: 'tree', title: 'Fir Tree · 5×5', hint: 'The fourth row fills all five squares. Start there.',
    art: ['..#..', '.###.', '..#..', '#####', '..#..'],
  },
  {
    id: 'gift', title: 'Wrapped Gift · 10×10', hint: 'The three fully filled rows lock in several long columns.',
    art: [
      '..##..##..', '...####...', '....##....', '##########', '##########',
      '.#..##..#.', '.#..##..#.', '.#..##..#.', '.#..##..#.', '##########',
    ],
  },
  {
    id: 'winter-lodge', title: 'Winter Lodge · 15×15', hint: 'Work upward from the full bottom row. Thirteen filled cells in a line of fifteen share eleven guaranteed squares.',
    art: [
      '.......#.......', '......###......', '.....#####.....', '....#######....', '...#########...',
      '..###########..', '.#############.', '###############', '.#############.', '.###...##..###.',
      '.###...##..###.', '.#############.', '.######...####.', '.######...####.', '###############',
    ],
  },
]

export function runs(cells: readonly boolean[]) {
  const runs: number[] = []
  let count = 0
  for (const filled of [...cells, false]) {
    if (filled) count += 1
    else if (count) {
      runs.push(count)
      count = 0
    }
  }
  return runs.length ? runs.join(' ') : '0'
}

type Mark = 'blank' | 'filled' | 'crossed'

function BlueprintBoard({ level, onSolved, solved }: {
  level: typeof blueprintLevels[number]; onSolved: () => void; solved: boolean
}) {
  const n = level.art.length
  const [history, setHistory] = useState<Mark[][]>([Array<Mark>(n * n).fill('blank')])
  const [mode, setMode] = useState<Mark>('filled')
  const marks = history[history.length - 1]
  const across = level.art.map((line) => runs([...line].map((cell) => cell === '#')))
  const down = level.art.map((_, col) => runs(level.art.map((row) => row[col] === '#')))
  const matches = (board: Mark[]) => ({
    rows: across.map((clue, row) => runs(board.slice(row * n, (row + 1) * n).map((mark) => mark === 'filled')) === clue),
    cols: down.map((clue, col) => runs(level.art.map((_, row) => board[row * n + col] === 'filled')) === clue),
  })
  const progress = matches(marks)

  function paint(index: number, mark: Mark) {
    if (solved) return
    const board = marks.slice()
    board[index] = board[index] === mark ? 'blank' : mark
    if (board[index] === marks[index]) return
    setHistory([...history, board])
    const result = matches(board)
    if (result.rows.every(Boolean) && result.cols.every(Boolean)) onSolved()
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const cell = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-blueprint-cell]')
    if (!cell) return
    const index = Number(cell.dataset.blueprintCell)
    const x = index % n
    const y = Math.floor(index / n)
    const next = {
      ArrowLeft: x > 0 ? index - 1 : index,
      ArrowRight: x < n - 1 ? index + 1 : index,
      ArrowUp: y > 0 ? index - n : index,
      ArrowDown: y < n - 1 ? index + n : index,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-blueprint-cell="${next}"]`)?.focus()
  }

  return <>
    <div className="puzzle-controls">
      <div className="puzzle-levels" aria-label="Drawing tools">
        <button type="button" className="puzzle-button" aria-pressed={mode === 'filled'} onClick={() => setMode('filled')}><Pencil size={16} /> Fill</button>
        <button type="button" className="puzzle-button" aria-pressed={mode === 'crossed'} onClick={() => setMode('crossed')}><X size={16} /> Cross</button>
        <button type="button" className="puzzle-button" aria-pressed={mode === 'blank'} onClick={() => setMode('blank')}><Eraser size={16} /> Erase</button>
      </div>
      <button type="button" className="puzzle-button" disabled={solved || history.length < 2} onClick={() => setHistory(history.slice(0, -1))}><Undo2 size={16} /> Undo</button>
    </div>
    <div className="puzzle-scroll" tabIndex={0} aria-label="Scrollable blueprint board">
      <div className="blueprint-board" style={{ '--cols': n } as CSSProperties} onKeyDown={moveFocus}>
        <div aria-hidden="true" />
        {down.map((clue, col) => <div className="blueprint-clue blueprint-down" key={col} data-match={progress.cols[col]}
          aria-label={`Column ${col + 1}: ${clue}`}>{clue.split(' ').map((run, runIndex) => <span key={runIndex}>{run}</span>)}</div>)}
        {across.map((clue, row) => (
          <Fragment key={row}>
            <div className="blueprint-clue" data-match={progress.rows[row]} aria-label={`Row ${row + 1}: ${clue}`}>{clue}</div>
            {marks.slice(row * n, (row + 1) * n).map((mark, col) => (
              <button type="button" key={col} className="puzzle-cell blueprint-cell" data-mark={mark} data-blueprint-cell={row * n + col} disabled={solved}
                aria-label={`Row ${row + 1}, column ${col + 1}, ${mark}`}
                onClick={() => paint(row * n + col, mode)} onContextMenu={(event) => { event.preventDefault(); paint(row * n + col, 'crossed') }}
              >{mark === 'crossed' ? '×' : ''}</button>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
    <PuzzleMessage>{solved ? 'The picture matches every clue.' : `${progress.rows.filter(Boolean).length}/${n} rows · ${progress.cols.filter(Boolean).length}/${n} columns match`}</PuzzleMessage>
  </>
}

export default function FrostedBlueprint() {
  return <PuzzleGame slug="frosted-blueprint" levels={blueprintLevels}
    rules={['Each clue lists the lengths of consecutive filled groups. A clue of 3 1 means three filled squares, at least one gap, then one filled square.', 'Use Cross to mark empty squares or right-click them. The arrow keys move between squares.', 'The puzzle clears once every row and column matches its clues.']}
    render={(level, onSolved, solved) => <BlueprintBoard level={level} solved={solved} onSolved={onSolved} />}
  />
}
