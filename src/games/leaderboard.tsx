import { useEffect, useState } from 'react'
import { Crown, Medal } from 'lucide-react'
import { getPlayer } from './player'

// Top 3 per game, for the players who used this browser. There is no server: every
// score stays in localStorage.

export type Standing = {
  top: Array<{ rank: number; name: string; score: number; isMe: boolean }>
  me: { best: number; rank: number } | null
  players: number
}

/** Only the high-score games are ranked. */
const RANKED = new Set([
  'giftCatcher', 'giftStack', 'sleighRun', 'ornamentPop', 'snowballToss',
  'northPolePinball', 'auroraRescue', 'jingleBeat', 'findSanta', 'candyTilt',
])

export function isRanked(board: string) {
  return RANKED.has(board)
}

export function formatBoardScore(board: string, value: number) {
  if (board === 'giftStack') return `${value} ${value === 1 ? 'box' : 'boxes'}`
  return `${value.toLocaleString()} pts`
}

// ---------------------------------------------------------------- data

const listeners = new Set<() => void>()
const boardKey = (board: string) => `holiday:scores:${board}`

/** Stored data is untrusted: anything that is not a [name, whole number] pair is dropped. */
function readScores(board: string): Map<string, number> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(boardKey(board)) ?? '[]')
    if (!Array.isArray(raw)) return new Map()
    return new Map(raw.filter((row): row is [string, number] =>
      Array.isArray(row) && typeof row[0] === 'string' && Number.isInteger(row[1]) && row[1] > 0 && row[1] <= 1_000_000_000))
  } catch {
    return new Map()
  }
}

/** Saves the player's score if it beats their own best on this board. */
export function submitScore(board: string, value: number) {
  const score = Math.round(value)
  if (!isRanked(board) || !Number.isFinite(score) || score < 1) return
  const scores = readScores(board)
  const name = getPlayer()
  if ((scores.get(name) ?? 0) >= score) return
  scores.set(name, score)
  try {
    localStorage.setItem(boardKey(board), JSON.stringify([...scores]))
  } catch {
    // Storage blocked: the score just isn't remembered.
  }
  listeners.forEach((listener) => listener())
}

export function readStanding(board: string): Standing {
  const name = getPlayer()
  const rows = [...readScores(board)]
    .sort((a, b) => b[1] - a[1])
    .map(([player, score], index) => ({ rank: index + 1, name: player, score, isMe: player === name }))
  const mine = rows.find((row) => row.isMe)
  return { top: rows.slice(0, 3), me: mine ? { best: mine.score, rank: mine.rank } : null, players: rows.length }
}

/** Standings reader; the component re-renders when a new score is saved. */
export function useStandings() {
  const [, setVersion] = useState(0)
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return (board: string): Standing | null => (isRanked(board) ? readStanding(board) : null)
}

// ---------------------------------------------------------------- panel

const MEDALS = ['text-amber-500', 'text-slate-400', 'text-orange-700']

/** "Top 3 on this device" panel for one game board. */
export function TopThree({ board, label }: { board: string; label?: string }) {
  const standing = useStandings()(board)
  if (!standing) return null
  const meInTop = standing.top.some((row) => row.isMe)

  return (
    <section className="holiday-top3 rounded-xl border border-amber-200 bg-amber-50/70 p-3" aria-label="Top 3 players on this device">
      <h3 className="flex items-center gap-1.5 font-bold text-neutral-a">
        <Crown className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" /> Top 3 on this device
      </h3>
      {label && <p className="mt-0.5 text-xs text-neutral-c">{label}</p>}
      {standing.top.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-b">No scores yet. Play a round and take the #1 spot!</p>
      ) : (
        <ol className="mt-2 space-y-1">
          {standing.top.map((row) => (
            <li
              key={row.rank}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${row.isMe ? 'bg-white font-semibold text-neutral-a ring-1 ring-amber-300' : 'text-neutral-b'}`}
            >
              <Medal className={`h-4 w-4 shrink-0 ${MEDALS[row.rank - 1] ?? 'text-neutral-c'}`} aria-label={`Rank ${row.rank}`} />
              <span className="min-w-0 flex-1 truncate">{row.isMe ? `${row.name} (you)` : row.name}</span>
              <span className="tabular-nums">{formatBoardScore(board, row.score)}</span>
            </li>
          ))}
          {standing.me && !meInTop && (
            <li className="mt-1 flex items-center gap-2 rounded-lg border-t border-dashed border-amber-200 bg-white px-2 py-1 text-sm font-semibold text-neutral-a ring-1 ring-amber-300">
              <span className="w-4 shrink-0 text-center text-xs font-bold text-amber-700">#{standing.me.rank}</span>
              <span className="min-w-0 flex-1 truncate">You</span>
              <span className="tabular-nums">{formatBoardScore(board, standing.me.best)}</span>
            </li>
          )}
        </ol>
      )}
      {standing.players > 0 && (
        standing.me && !meInTop ? (
          <p className="mt-2 text-xs text-neutral-c">
            {standing.players} players on this device.{' '}
            <b className="text-amber-800">Beat {formatBoardScore(board, standing.top[standing.top.length - 1].score)} to reach the Top 3!</b>
          </p>
        ) : (
          <p className="mt-2 text-xs text-neutral-c">
            {standing.me
              ? `${standing.players} ${standing.players === 1 ? 'player' : 'players'} on this device so far. Hold on to your spot!`
              : `${standing.players} ${standing.players === 1 ? 'player has' : 'players have'} scored so far. Finish a round to join the ranking.`}
          </p>
        )
      )}
    </section>
  )
}

const RANK_LINE = 'holiday-rank-line mx-auto mt-3 flex max-w-xs items-center justify-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200'

/**
 * One line for a game's end screen: where the player now stands.
 */
export function RankLine({ board }: { board: string }) {
  const standing = useStandings()(board)
  if (!standing) return null
  const { me, top } = standing
  if (!me) {
    return (
      <p role="status" className={RANK_LINE}>
        <Crown className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
        <span>No rank yet. Score points in a round to join the ranking!</span>
      </p>
    )
  }
  const target = me.rank > 3 ? top[top.length - 1] : top[me.rank - 2]
  const text = me.rank === 1
    ? "You're #1 on this device!"
    : me.rank <= 3
      ? `You're #${me.rank} on this device.${target ? ` Beat ${formatBoardScore(board, target.score)} to move up!` : ''}`
      : `You're #${me.rank} of ${standing.players} on this device.${target ? ` Beat ${formatBoardScore(board, target.score)} for the Top 3!` : ''}`
  return (
    <p role="status" className={RANK_LINE}>
      {me.rank <= 3
        ? <Medal className={`h-4 w-4 shrink-0 ${MEDALS[me.rank - 1]}`} aria-hidden="true" />
        : <Crown className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />}
      <span>{text}</span>
    </p>
  )
}
