import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Lightbulb, RotateCcw, Trophy } from 'lucide-react'
import { HOLIDAY_GAMES } from '../games'
import { GameResultActions, GameShell, readBest, saveBestIfBetter } from '../shared'
import GamePicker from '../GamePicker'
import './puzzles.css'

type Level = { id: string; title: string; hint: string }

export default function PuzzleGame<T extends Level>({
  slug, levels, rules, example, render,
}: {
  slug: string
  levels: readonly T[]
  rules: readonly string[]
  /** A small worked example under the rules. */
  example?: ReactNode
  render: (level: T, onSolved: () => void, solved: boolean) => ReactNode
}) {
  const game = HOLIDAY_GAMES.find((item) => item.slug === slug)!
  const [index, setIndex] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [hint, setHint] = useState(false)
  const [solved, setSolved] = useState(false)
  const completionRef = useRef<HTMLDialogElement>(null)
  const levelTitleRef = useRef<HTMLHeadingElement>(null)
  const completionTitleId = useId()
  const level = levels[index]
  const progressKey = (id: string) => `${slug}:clear:${id}`
  const cleared = levels.filter(({ id }) => readBest(progressKey(id)) === 1).length
  const nextLevel = levels[index + 1]

  useEffect(() => {
    const dialog = completionRef.current
    if (solved && dialog && !dialog.open) dialog.showModal()
  }, [solved, attempt])

  function select(next: number) {
    completionRef.current?.close()
    setIndex(next)
    setAttempt((value) => value + 1)
    setHint(false)
    setSolved(false)
  }

  function finish() {
    saveBestIfBetter(progressKey(level.id), 1)
    setSolved(true)
  }

  return (
    <GameShell
      emoji={game.emoji}
      title={game.title}
      subtitle={game.blurb}
      aside={
        <section className="puzzle-guide">
          <h2>How to play</h2>
          <ol>{rules.map((rule) => <li key={rule}>{rule}</li>)}</ol>
          {example}
          <button type="button" className="puzzle-button puzzle-hint" onClick={() => setHint(!hint)} aria-expanded={hint}>
            <Lightbulb size={17} /> {hint ? 'Hide hint' : 'Show hint'}
          </button>
          {hint && <p className="puzzle-tip">{level.hint}</p>}
        </section>
      }
    >
      <section className={`puzzle-shell puzzle-${slug}`}>
        <header className="puzzle-masthead">
          <div>
            <p>{game.puzzle?.difficulty} · Untimed</p>
            <h2 ref={levelTitleRef} tabIndex={-1}>{level.title}</h2>
          </div>
          <span className="puzzle-emblem" aria-hidden="true">{game.emoji}</span>
        </header>
        <div className="puzzle-toolbar">
          <div className="puzzle-levels puzzle-level-buttons" aria-label="Choose a puzzle">
            {levels.map(({ id, title }, number) => (
              <button key={id} type="button" aria-pressed={number === index} className="puzzle-button" onClick={() => select(number)}>
                {readBest(progressKey(id)) === 1 && <Check size={15} aria-hidden="true" />} {title}
              </button>
            ))}
          </div>
          <div className="puzzle-field puzzle-level-select">
            <GamePicker label="Choose a puzzle" hideLabel value={index} onChange={select}
              choices={levels.map(({ id, title }, number) => ({
                value: number,
                label: title,
                detail: readBest(progressKey(id)) === 1 ? 'Completed' : undefined,
              }))}
            />
          </div>
          <button type="button" className="puzzle-button" onClick={() => select(index)}><RotateCcw size={16} /> Restart</button>
        </div>
        <div className="puzzle-content" key={`${level.id}:${attempt}`}>{render(level, finish, solved)}</div>
        <footer className="puzzle-footer">
          <p role="status">{solved ? 'Level complete!' : `${cleared} of ${levels.length} solved in this browser`}</p>
          {solved && nextLevel && (
            <button type="button" className="puzzle-button puzzle-primary" onClick={() => select(index + 1)}>
              Next level <ChevronRight size={17} />
            </button>
          )}
        </footer>
        {solved && (
          <dialog ref={completionRef} className="puzzle-completion" data-has-next={!!nextLevel} aria-labelledby={completionTitleId}
            onClose={() => levelTitleRef.current?.focus({ preventScroll: true })}
          >
            <div className="puzzle-completion-badge" aria-hidden="true"><Trophy size={34} /></div>
            <h2 id={completionTitleId}>Level complete!</h2>
            <p className="puzzle-completion-level">{level.title}</p>
            <p>{cleared === levels.length ? 'You completed every level in this game.' : `${Math.max(1, cleared)} of ${levels.length} levels complete`}</p>
            <GameResultActions onReplay={() => select(index)}>
              {nextLevel && (
                <button type="button" className="puzzle-button puzzle-primary" onClick={() => select(index + 1)}>
                  Next level <ChevronRight size={17} />
                </button>
              )}
              <button type="button" className="puzzle-button" onClick={() => completionRef.current?.close()}>Review board</button>
            </GameResultActions>
          </dialog>
        )}
      </section>
    </GameShell>
  )
}

export function PuzzleMessage({ children }: { children: ReactNode }) {
  return <p className="puzzle-feedback" role="status">{children}</p>
}
