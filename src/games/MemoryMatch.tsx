import { useCallback, useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { BestNote, GameResultActions, GameShell, HowTo, HudBar, Overlay, formatClock, readBest, saveBestIfBetter } from './shared'

// Memory Match: flip two cards at a time and find every festive pair.
// Plain DOM (no canvas, no animation loop); the clock only ticks while the tab is visible.

const SYMBOLS = ['🔔', '⭐', '🎄', '🎁', '⛄', '🦌', '🕯️', '🍪', '🧦', '❄️', '🎅', '🍭']

type Level = 'easy' | 'hard'
const LEVELS: Record<Level, { pairs: number; cols: string; maxW: string; label: string }> = {
  easy: { pairs: 8, cols: 'grid-cols-4', maxW: 'max-w-[520px] lg:max-w-[620px]', label: 'Easy · 4×4' },
  hard: { pairs: 12, cols: 'grid-cols-6', maxW: 'max-w-[760px]', label: 'Hard · 6×4' },
}
const MISMATCH_MS = 800

type Card = { id: number; symbol: string; matched: boolean }

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function dealCards(level: Level): Card[] {
  const symbols = shuffle(SYMBOLS).slice(0, LEVELS[level].pairs)
  return shuffle([...symbols, ...symbols]).map((symbol, id) => ({ id, symbol, matched: false }))
}

const bestId = (level: Level) => `memoryMatch:${level}`

export default function MemoryMatch() {
  const [level, setLevel] = useState<Level>('easy')
  const [cards, setCards] = useState<Card[]>(() => dealCards('easy'))
  const [open, setOpen] = useState<number[]>([])
  const [moves, setMoves] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [started, setStarted] = useState(false)
  const [finished, setFinished] = useState(false)
  const [newBest, setNewBest] = useState(false)
  const [best, setBest] = useState(() => readBest(bestId('easy'), 1))
  const lockRef = useRef(false)
  const timeoutRef = useRef<number | null>(null)

  const newRound = useCallback((lvl: Level) => {
    if (timeoutRef.current != null) window.clearTimeout(timeoutRef.current)
    lockRef.current = false
    setLevel(lvl)
    setCards(dealCards(lvl))
    setOpen([])
    setMoves(0)
    setSeconds(0)
    setStarted(false)
    setFinished(false)
    setNewBest(false)
    setBest(readBest(bestId(lvl), 1))
  }, [])

  // Clock: runs only during a round, and skips seconds while the tab is hidden.
  useEffect(() => {
    if (!started || finished) return
    const id = window.setInterval(() => {
      if (!document.hidden) setSeconds((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [started, finished])

  useEffect(
    () => () => {
      if (timeoutRef.current != null) window.clearTimeout(timeoutRef.current)
    },
    [],
  )

  function flip(index: number) {
    if (finished || lockRef.current) return
    const card = cards[index]
    if (card.matched || open.includes(index)) return
    if (!started) setStarted(true)

    const nextOpen = [...open, index]
    if (nextOpen.length < 2) {
      setOpen(nextOpen)
      return
    }

    const nextMoves = moves + 1
    setMoves(nextMoves)
    const [a, b] = nextOpen
    if (cards[a].symbol === cards[b].symbol) {
      const nextCards = cards.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c))
      setCards(nextCards)
      setOpen([])
      if (nextCards.every((c) => c.matched)) {
        setFinished(true)
        const isBest = saveBestIfBetter(bestId(level), nextMoves, true)
        setNewBest(isBest)
        if (isBest) setBest(nextMoves)
      }
    } else {
      setOpen(nextOpen)
      lockRef.current = true
      timeoutRef.current = window.setTimeout(() => {
        setOpen([])
        lockRef.current = false
      }, MISMATCH_MS)
    }
  }

  const pairsFound = cards.filter((c) => c.matched).length / 2
  const cfg = LEVELS[level]

  return (
    <GameShell
      emoji="🔔"
      title="Memory Match"
      subtitle="Holiday Corner · find all the festive pairs."
      aside={
        <>
          <HowTo
            items={[
              'Click a card to flip it, then flip a second one.',
              'Same picture? The pair stays open. Different? They flip back.',
              'Find every pair in as few moves as you can.',
              'Keyboard: Tab to a card and press Enter.',
            ]}
          />
          <div>
            <h3 className="font-bold text-neutral-a">Level</h3>
            <div className="mt-2 inline-flex rounded-lg border border-neutral-e p-0.5">
              {(Object.keys(LEVELS) as Level[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => newRound(l)}
                  className={`min-h-9 rounded-md px-3 py-1 text-sm font-semibold transition ${
                    level === l ? 'bg-primary-a text-white' : 'text-neutral-b hover:bg-neutral-g'
                  }`}
                >
                  {LEVELS[l].label}
                </button>
              ))}
            </div>
          </div>
          <BestNote ranked={false} text={best != null ? `Best (${cfg.label}): ${best} moves.` : 'No best score yet for this level.'} />
        </>
      }
    >
      <div className={`memory-panel mx-auto ${cfg.maxW}`} data-level={level}>
        <HudBar>
          <span className="font-semibold text-neutral-a">
            Moves <span className="ml-1 tabular-nums text-primary-a">{moves}</span>
          </span>
          <span className="text-neutral-b">
            Pairs {pairsFound}/{cfg.pairs}
          </span>
          <span className="font-semibold tabular-nums text-neutral-a">⏱ {formatClock(seconds)}</span>
          <button type="button" onClick={() => newRound(level)} className="inline-flex min-h-9 items-center gap-1 rounded px-2 py-1 text-neutral-c hover:bg-neutral-g">
            <RotateCcw className="h-4 w-4" /> New game
          </button>
        </HudBar>

        <div className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl border border-neutral-e bg-gradient-to-br from-[#0b1d3a] to-[#1e3a5f]">
          <div className={`col-start-1 row-start-1 grid self-center ${cfg.cols} gap-2 p-3 sm:gap-3 sm:p-4`}>
            {cards.map((card, i) => {
              const faceUp = card.matched || open.includes(i)
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => flip(i)}
                  aria-label={faceUp ? `Card ${i + 1}: ${card.symbol}` : `Card ${i + 1}, face down`}
                  className="aspect-square rounded-xl outline-none [perspective:600px] focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <span
                    className="relative block h-full w-full transition-transform duration-300 [transform-style:preserve-3d]"
                    style={{ transform: faceUp ? 'rotateY(180deg)' : 'none' }}
                  >
                    {/* back */}
                    <span className="absolute inset-0 flex items-center justify-center rounded-xl border-2 border-white/30 bg-gradient-to-br from-red-600 to-red-800 text-2xl text-white/80 shadow [backface-visibility:hidden] sm:text-3xl">
                      ❄
                    </span>
                    {/* face */}
                    <span
                      className={`absolute inset-0 flex items-center justify-center rounded-xl border-2 bg-white text-3xl shadow [backface-visibility:hidden] [transform:rotateY(180deg)] sm:text-4xl ${
                        card.matched ? 'border-green-500 bg-green-50' : 'border-amber-300'
                      }`}
                    >
                      {card.symbol}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          {finished && (
            <Overlay>
              <p className="text-3xl">{newBest ? '🏆' : '🎉'}</p>
              <h2 className="mt-1 text-lg font-bold text-neutral-a">{newBest ? 'New best score!' : 'All pairs found!'}</h2>
              <p className="mt-2 text-sm text-neutral-c">
                <b className="text-2xl text-primary-a">{moves}</b> moves in <b>{formatClock(seconds)}</b>
              </p>
              {best != null && <p className="text-xs text-neutral-c">Your best ({cfg.label}): {best} moves</p>}
              <GameResultActions onReplay={() => newRound(level)} />
            </Overlay>
          )}
        </div>
      </div>
    </GameShell>
  )
}
