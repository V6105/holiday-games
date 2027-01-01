import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Crown, Play, Trophy } from 'lucide-react'
import { HOLIDAY_GAMES } from './games'
import { readBest } from './shared'
import { formatBoardScore, isRanked, useStandings } from './leaderboard'
import { DEFAULT_PLAYER, MAX_NAME, getPlayer, setPlayer } from './player'
import HolidayVillage from './HolidayVillage'
import './holiday.css'

// The card's best id is also its Top 3 board (only the high-score games are ranked).
const rankedBoards = HOLIDAY_GAMES.map((game) => game.bestId ?? '').filter(isRanked)

// Holiday Corner home: the village, then one card per game.
export default function HolidayCorner() {
  const standing = useStandings()
  const [name, setName] = useState(() => (getPlayer() === DEFAULT_PLAYER ? '' : getPlayer()))
  return (
    <div className="holiday-hub">
      <HolidayVillage boards={rankedBoards} standing={standing} />

      <div id="holiday-games" className="mb-4 flex scroll-mt-4 flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-neutral-a">All {HOLIDAY_GAMES.length} games</h2>
          <p className="mt-0.5 text-sm text-neutral-c">Scores stay in this browser. Change the name to let a friend play against you.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-neutral-b">
          Player name
          <input
            value={name}
            maxLength={MAX_NAME}
            placeholder={DEFAULT_PLAYER}
            autoComplete="off"
            onChange={(event) => { setPlayer(event.target.value); setName(event.target.value) }}
            className="w-40 rounded-lg border border-neutral-e bg-white px-3 py-2 text-sm text-neutral-a"
          />
        </label>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">
        {HOLIDAY_GAMES.map((game) => {
          const best = game.bestId ? readBest(game.bestId, game.bestMin ?? 0) : null
          const leader = game.bestId ? standing(game.bestId)?.top[0] : undefined
          return (
            <Link
              key={game.slug}
              to={game.slug}
              className="group flex flex-col overflow-hidden rounded-xl border border-neutral-e bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md"
            >
              <div className={`holiday-arcade-cover flex h-28 items-center justify-center bg-gradient-to-br ${game.tint}`}>
                <span className="select-none text-5xl transition group-hover:scale-110" aria-hidden="true">
                  {game.emoji}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-bold text-neutral-a">{game.title}</h3>
                <p className="mt-1 flex-1 text-sm text-neutral-c">{game.blurb}</p>
                {leader && game.bestId && (
                  <p className="mt-2 flex items-center gap-1 truncate text-xs font-medium text-amber-700">
                    <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                    <span className="truncate">{leader.isMe ? 'You lead' : `${leader.name} leads`} · {formatBoardScore(game.bestId, leader.score)}</span>
                  </p>
                )}
                <div className="mt-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-xs text-neutral-c">
                    {game.puzzle ? (
                      `${game.puzzle.difficulty} · ${game.puzzle.modes}`
                    ) : game.bestId ? (
                      <>
                        <Trophy className="h-3.5 w-3.5 text-amber-500" />
                        {best != null && game.formatBest ? `Best: ${game.formatBest(best)}` : 'Not played yet'}
                      </>
                    ) : (
                      'Just for fun'
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-primary-a px-3 py-1.5 text-xs font-semibold text-white group-hover:opacity-90">
                    <Play className="h-3.5 w-3.5" /> Play
                  </span>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
