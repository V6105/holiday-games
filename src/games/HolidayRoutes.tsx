import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { HOLIDAY_HOME_PATH } from './player'
import HolidayCorner from './HolidayCorner'

// Each game is its own chunk: opening the Holiday Corner downloads only the home
// page, and a game's code is fetched only when that game is opened.
const GiftCatcher = lazy(() => import('./GiftCatcher'))
const GiftStack = lazy(() => import('./GiftStack'))
const SleighRun = lazy(() => import('./SleighRun'))
const MemoryMatch = lazy(() => import('./MemoryMatch'))
const OrnamentPop = lazy(() => import('./OrnamentPop'))
const SnowballToss = lazy(() => import('./SnowballToss'))
const SlidePuzzle = lazy(() => import('./SlidePuzzle'))
const DecorateTree = lazy(() => import('./DecorateTree'))
const NorthPolePinball = lazy(() => import('./pinball/NorthPolePinball'))
const ReindeerRally = lazy(() => import('./arcade/ReindeerRally'))
const IceRinkShowdown = lazy(() => import('./arcade/IceRinkShowdown'))
const AuroraRescue = lazy(() => import('./arcade/AuroraRescue'))
const JingleBeat = lazy(() => import('./arcade/JingleBeat'))
const FindSanta = lazy(() => import('./arcade/FindSanta'))
const CandyTilt = lazy(() => import('./arcade/CandyTilt'))
const TitleDetective = lazy(() => import('./puzzles/TitleDetective'))
const RoutePlanner = lazy(() => import('./puzzles/RoutePlanner'))
const MissingGift = lazy(() => import('./puzzles/MissingGift'))
const FrostedBlueprint = lazy(() => import('./puzzles/FrostedBlueprint'))
const WrapItRight = lazy(() => import('./puzzles/WrapItRight'))
const SantasWorkshop = lazy(() => import('./puzzles/SantasWorkshop'))

/**
 * If a game's code can't be downloaded (network drop, or a new version was
 * deployed while the page was open), show a small message instead of a blank page.
 */
class GameLoadBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean; prevKey: string }> {
  state = { failed: false, prevKey: this.props.resetKey }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: { failed: boolean; prevKey: string }) {
    return props.resetKey === state.prevKey ? null : { failed: false, prevKey: props.resetKey }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="mx-auto mt-6 max-w-md rounded-xl border border-neutral-e bg-white p-6 text-center">
        <p className="text-3xl" aria-hidden="true">🎁</p>
        <h2 className="mt-2 font-bold text-neutral-a">This game couldn't load</h2>
        <p className="mt-1 text-sm text-neutral-c">Check your connection and try again.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-primary-a px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
            Reload
          </button>
          <Link to={HOLIDAY_HOME_PATH} className="rounded-lg border border-neutral-e px-4 py-2 text-sm font-medium text-neutral-b hover:bg-neutral-g">
            All games
          </Link>
        </div>
      </div>
    )
  }
}

export default function HolidayRoutes() {
  const { pathname } = useLocation()
  return (
    <GameLoadBoundary resetKey={pathname}>
    <Suspense fallback={<div className="p-6 text-sm text-neutral-c">Loading game...</div>}>
      <Routes>
        <Route index element={<HolidayCorner />} />
        <Route path="gift-catcher" element={<GiftCatcher />} />
        <Route path="gift-stack" element={<GiftStack />} />
        <Route path="sleigh-run" element={<SleighRun />} />
        <Route path="memory-match" element={<MemoryMatch />} />
        <Route path="ornament-pop" element={<OrnamentPop />} />
        <Route path="snowball-toss" element={<SnowballToss />} />
        <Route path="slide-puzzle" element={<SlidePuzzle />} />
        <Route path="decorate-tree" element={<DecorateTree />} />
        <Route path="north-pole-pinball" element={<NorthPolePinball />} />
        <Route path="reindeer-rally" element={<ReindeerRally />} />
        <Route path="ice-rink-showdown" element={<IceRinkShowdown />} />
        <Route path="aurora-rescue" element={<AuroraRescue />} />
        <Route path="jingle-beat" element={<JingleBeat />} />
        <Route path="find-santa" element={<FindSanta />} />
        <Route path="candy-tilt" element={<CandyTilt />} />
        <Route path="title-detective" element={<TitleDetective />} />
        <Route path="route-planner" element={<RoutePlanner />} />
        <Route path="missing-gift" element={<MissingGift />} />
        <Route path="frosted-blueprint" element={<FrostedBlueprint />} />
        <Route path="wrap-it-right" element={<WrapItRight />} />
        <Route path="santas-workshop" element={<SantasWorkshop />} />
        <Route path="*" element={<Navigate to={HOLIDAY_HOME_PATH} replace />} />
      </Routes>
    </Suspense>
    </GameLoadBoundary>
  )
}
