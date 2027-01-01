import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import PuzzleGame, { PuzzleMessage } from './PuzzleGame'
import GamePicker from '../GamePicker'

type Entry = readonly [elf: string, room: string, gift: string]
export const mysteryLevels = [
  {
    id: 'toy-train', title: 'The Missing Train',
    hint: 'Fill Ivy, Noel, and Wren’s times first. The remaining time belongs to Robin.',
    solution: [['Ivy', 'Attic', 'Kite'], ['Robin', 'Studio', 'Train'], ['Noel', 'Library', 'Drum'], ['Wren', 'Cabin', 'Bear']] as readonly Entry[],
    clues: [
      'Ivy arrived first. Noel arrived two slots after Ivy, and Wren arrived after Noel.',
      'Noel was in the Library. The Attic was used two slots before the Library.',
      'Robin used the Studio.',
      'The Kite was in the Attic, and the Drum was in the Library.',
      'The Train was packed one slot after the Kite.',
    ],
  },
  {
    id: 'midnight-delivery', title: 'Five at Midnight',
    hint: 'Avery is exactly two slots before Ivy. Once Wren and Noel are placed, only one pair of positions fits.',
    solution: [['Wren', 'Cabin', 'Bear'], ['Noel', 'Studio', 'Train'], ['Avery', 'Attic', 'Kite'], ['Robin', 'Garden', 'Drum'], ['Ivy', 'Library', 'Puzzle']] as readonly Entry[],
    clues: [
      'Wren arrived first. Noel arrived immediately after Wren.',
      'Avery arrived exactly two slots before Ivy. Robin arrived after Avery.',
      'Wren used the Cabin and Noel used the Studio. The Attic was used before the Garden, and the Garden before the Library.',
      'The Bear was in the Cabin and the Train was in the Studio.',
      'The Kite was in neither the Garden nor the Library. The Drum was packed before the Puzzle.',
    ],
  },
]

const categories = ['Elf', 'Room', 'Gift']

function MysteryBoard({ level, onSolved, solved }: {
  level: typeof mysteryLevels[number]; onSolved: () => void; solved: boolean
}) {
  const [answers, setAnswers] = useState(() => level.solution.map(() => ['', '', '']))
  const [notice, setNotice] = useState('')
  const options = categories.map((_, col) => level.solution.map((row) => row[col]).sort())

  function check() {
    if (answers.every((row, index) => row.every((value, col) => value === level.solution[index][col]))) onSolved()
    else setNotice('At least one assignment conflicts with the clues. Try the time clues before narrowing down the gifts.')
  }

  return <>
    <section className="puzzle-panel mystery-clues">
      <h3>Witness statements</h3>
      <ol>{level.clues.map((clue) => <li key={clue}>{clue}</li>)}</ol>
    </section>
    <div className="mystery-rows">
      {answers.map((entry, row) => (
        <fieldset key={row} className="puzzle-panel mystery-row">
          <legend><Clock3 size={15} /> {8 + row}:00</legend>
          <div>
            {entry.map((value, col) => (
              <div className="puzzle-field" key={categories[col]}>
                <GamePicker label={categories[col]} accessibleLabel={`${categories[col]} at ${8 + row}:00`} value={value} disabled={solved}
                  choices={[{ value: '', label: 'Choose' }, ...options[col].map(option => ({
                    value: option, label: option, disabled: value !== option && answers.some(other => other[col] === option),
                  }))]}
                  onChange={(updated) => {
                    setNotice('')
                    setAnswers((previous) => previous.map((items, index) => index === row ? items.map((item, field) => field === col ? updated : item) : items))
                  }}
                />
              </div>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
    <button type="button" className="puzzle-button puzzle-primary" disabled={solved || !answers.every((entry) => entry.every(Boolean))} onClick={check}>Check deductions</button>
    <PuzzleMessage>{solved ? 'The timeline matches all the witness statements.' : notice}</PuzzleMessage>
  </>
}

export default function MissingGift() {
  return <PuzzleGame slug="missing-gift" levels={mysteryLevels}
    rules={['Assign one elf, room, and gift to each time slot.', 'Each elf, room, and gift appears exactly once.', 'Use the witness statements to build a timeline, then check your deductions.']}
    render={(level, onSolved, solved) => <MysteryBoard level={level} onSolved={onSolved} solved={solved} />}
  />
}
