import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronRight, Play, Snowflake, Trophy, UserRound, Zap } from 'lucide-react'
import {
  AllGameLink, BestNote, GameResultActions, GameShell, HowTo, Overlay, PauseButton, PrimaryButton, UI_FONT,
  prepareCanvas, readBest, roundRect, saveBestIfBetter, toCanvasPoint, useAnimationLoop, usePauseWhenHidden, useRedrawOnResize,
} from '../shared'
import { GOAL_HALF, MALLET, MID, OPPONENTS, PUCK, RAIL, RINK_H, RINK_W, newMatch, runHockey, type HockeyState, type Point } from './hockeyEngine'
import GamePicker from '../GamePicker'
import './winter-arcade.css'
import './hockey.css'

const GAME_ID = 'iceRinkShowdown'
const W = RINK_W
const H = RINK_H
const CENTER = W / 2
const opponentIcons = [Snowflake, Zap, Trophy]
const opponentNotes = ['Gives you time to line up shots', 'Moves quickly across the crease', 'Fastest and covers the most ice']
const opponents = OPPONENTS.map((opponent, index) => ({
  value: index, label: opponent.name, icon: opponentIcons[index], detail: opponentNotes[index],
}))
type Status = 'ready' | 'playing' | 'paused' | 'over'
const vectors: Record<string, Point> = {
  arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 }, arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();ctx.arc(x, y, radius, 0, Math.PI * 2)
}

function drawIce(ctx: CanvasRenderingContext2D, state: HockeyState) {
  const ice = ctx.createLinearGradient(0, 0, W, H)
  ice.addColorStop(0, '#233a66');ice.addColorStop(.52, '#193956');ice.addColorStop(1, '#115161')
  ctx.fillStyle = ice;ctx.fillRect(0, 0, W, H)
  ctx.lineCap = 'round'
  const tint = ctx.createLinearGradient(0,0,0,H)
  tint.addColorStop(0,'#b0d9ed');tint.addColorStop(.49,'#def3f9');tint.addColorStop(1,'#99d7e3')
  roundRect(ctx, RAIL, RAIL, W - RAIL * 2, H - RAIL * 2, 22)
  ctx.fillStyle=tint;ctx.fill()
  ctx.strokeStyle='#6e97b7';ctx.lineWidth=4;ctx.stroke()
  for(let i=0;i<95;i+=1){
    const x = 40 + (i * 83) % 418, y = 43 + (i * 67) % 515
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x + 8 + i%7,y - 2);ctx.strokeStyle='#fbffff50';ctx.lineWidth=1;ctx.stroke()
  }
  ctx.beginPath();ctx.moveTo(RAIL+3,MID);ctx.lineTo(W-RAIL-3,MID);ctx.strokeStyle='#487ab482';ctx.lineWidth=3
  ctx.setLineDash([9,7]);ctx.stroke();ctx.setLineDash([])
  circle(ctx,CENTER,MID,60);ctx.strokeStyle='#5f91b990';ctx.lineWidth=3;ctx.stroke()
  circle(ctx,CENTER,MID,8);ctx.fillStyle='#79a5c7';ctx.fill()
  for (const [top, color] of [[true, '#ec829c'], [false, '#40b7c6']] as const) {
    const y = top ? RAIL - 3 : H - RAIL - 9
    roundRect(ctx,CENTER-GOAL_HALF,y,GOAL_HALF*2,12,5);ctx.fillStyle=color;ctx.fill()
    ctx.lineWidth=1.8;ctx.strokeStyle=color
    ctx.beginPath();ctx.arc(CENTER, top?22:H-22, 62, top?0:Math.PI, top?Math.PI:Math.PI*2);ctx.stroke()
  }

  for (const [disk, color, inner] of [[state.cpu,'#bd456b','#ffbacd'],[state.player,'#13748a','#8df4ee']] as const) {
    ctx.save();ctx.shadowColor='#17466b88';ctx.shadowBlur=12;ctx.shadowOffsetY=4
    circle(ctx,disk.x,disk.y,MALLET);ctx.fillStyle=color;ctx.fill()
    ctx.restore()
    circle(ctx,disk.x,disk.y, MALLET - 4);ctx.strokeStyle=inner;ctx.lineWidth=3;ctx.stroke()
    circle(ctx,disk.x,disk.y, MALLET * .48);ctx.fillStyle=inner;ctx.fill()
    circle(ctx,disk.x,disk.y,4);ctx.fillStyle=color;ctx.fill()
  }
  const puck = state.puck
  ctx.save();ctx.shadowColor='#17334890';ctx.shadowBlur=8;ctx.shadowOffsetY=3
  circle(ctx,puck.x,puck.y,PUCK);ctx.fillStyle='#182946';ctx.fill();ctx.restore()
  circle(ctx,puck.x,puck.y,PUCK-3);ctx.strokeStyle='#e4f7ff';ctx.lineWidth=1.8;ctx.stroke()
  if (state.serve > 0 && !state.over) {
    ctx.fillStyle='#142b46e8';roundRect(ctx,CENTER-119,MID-30,238,60,17);ctx.fill()
    ctx.fillStyle='#e9f8ff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`850 23px ${UI_FONT}`;ctx.fillText(state.message,CENTER,MID)
  }
}

export default function IceRinkShowdown() {
  const [opponentIndex,setOpponentIndex] = useState(0)
  const [status,setStatus] = useState<Status>('ready')
  const [score,setScore] = useState({ you: 0, cpu: 0 })
  const [wins,setWins] = useState(() => readBest(GAME_ID) ?? 0)
  const [match] = useState(() => ({ current:newMatch() }))
  const play = useRef(false)
  const aim = useRef<Point>({ x: CENTER, y:483 })
  const pointer = useRef<number | null>(null)
  const keys = useRef(new Set<string>())
  const canvas = useRef<HTMLCanvasElement>(null)
  const cabinet = useRef<HTMLDivElement>(null)
  const opponent = OPPONENTS[opponentIndex]
  const won = score.you > score.cpu

  const render = useCallback(() => {
    const draw = canvas.current && prepareCanvas(canvas.current, W, H)
    if (draw) drawIce(draw, match.current)
  }, [match])
  useRedrawOnResize(canvas, render)
  useEffect(() => {
    const panel = cabinet.current
    if (status !== 'playing' || !panel) return
    const viewport = panel.closest('main')?.getBoundingClientRect()
    const rink = panel.getBoundingClientRect()
    if (viewport && (rink.bottom > viewport.bottom || rink.top < viewport.top)) {
      panel.scrollIntoView({ block: rink.bottom > viewport.bottom ? 'end' : 'start' })
    }
    panel.focus({ preventScroll: true })
  }, [status])

  const release = useCallback(() => {
    keys.current.clear()
    pointer.current = null
  }, [])
  const pause = useCallback(() => {
    if (!play.current) return
    play.current = false;release();setStatus('paused')
  }, [release])
  usePauseWhenHidden(pause)

  function start(index = opponentIndex) {
    setOpponentIndex(index);match.current = newMatch();aim.current = {x:CENTER,y:483}
    setScore({you:0,cpu:0});release();play.current = true;setStatus('playing');render()
  }

  function resume() {
    play.current = true;setStatus('playing')
  }

  function chooseOpponent(index: number) {
    setOpponentIndex(index)
    match.current = newMatch()
    setScore({ you: 0, cpu: 0 })
    setStatus('ready')
    render()
  }

  useAnimationLoop((dt) => {
    if (!play.current) return
    const current = match.current
    const direction = { x: 0, y: 0 }
    for (const key of keys.current) {
      direction.x += vectors[key].x
      direction.y += vectors[key].y
    }
    if (direction.x || direction.y) {
      const distance = 0.51 * dt / Math.hypot(direction.x,direction.y)
      aim.current = {
        x: clamp(aim.current.x + direction.x * distance, RAIL + MALLET, W - RAIL - MALLET),
        y: clamp(aim.current.y + direction.y * distance, MID + MALLET, H - RAIL - MALLET),
      }
    }
    const before = current.playerGoals + current.cpuGoals
    runHockey(current, opponent, aim.current, dt)
    if (current.playerGoals + current.cpuGoals !== before) {
      setScore({ you:current.playerGoals, cpu:current.cpuGoals })
      aim.current = { x:current.player.x, y:current.player.y }
    }
    render()
    if (current.over) {
      play.current = false;release()
      if (current.playerGoals > current.cpuGoals) {
        const updated = Math.max(wins,readBest(GAME_ID) ?? 0)+1
        saveBestIfBetter(GAME_ID,updated);setWins(updated)
      }
      setStatus('over')
    }
  }, status === 'playing')

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Escape' && !event.repeat) {
      event.preventDefault()
      if (status === 'playing') pause()
      else if (status === 'paused') resume()
    }
    const key = event.key.toLowerCase()
    if (play.current && Object.prototype.hasOwnProperty.call(vectors, key)) {
      event.preventDefault();keys.current.add(key)
    }
  }

  function movePointer(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId) return
    const spot = toCanvasPoint(event, event.currentTarget, W, H)
    aim.current = { x: clamp(spot.x, RAIL + MALLET, W - RAIL - MALLET), y: clamp(spot.y, MID + MALLET, H - RAIL - MALLET) }
  }

  function startPointer(event: PointerEvent<HTMLCanvasElement>) {
    if (!play.current || event.button !== 0 || pointer.current !== null) return
    pointer.current = event.pointerId
    cabinet.current?.focus({preventScroll:true})
    event.currentTarget.setPointerCapture(event.pointerId)
    movePointer(event)
  }

  function stopPointer(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current === event.pointerId) pointer.current = null
  }

  return (
    <GameShell emoji="🏒" title="Ice Rink Showdown" subtitle="Bank the puck off the rails and beat the computer to three goals."
      aside={<><HowTo items={[
        'Click and drag your teal mallet, or use the arrows or WASD to skate.',
        'You defend the lower goal. Strike from an angle to bank the puck around the pink opponent.',
        'First to three goals takes the match. After a win, try a tougher opponent.',
        'Use Pause or Esc to take a break.',
      ]} /><BestNote ranked={false} text={`Matches won: ${wins}.`} /></>}
    >
      <div className="hockey-arena">
        <div className="hockey-dashboard">
          <GamePicker label="Opponent" icon={UserRound} choices={opponents} value={opponentIndex} onChange={chooseOpponent} disabled={status === 'playing' || status === 'paused'} />
          <dl className="hockey-scoreboard" aria-label="Score">
            <div><dt>You</dt><dd>{score.you}</dd></div>
            <div><dt>First to</dt><dd>3</dd></div>
            <div><dt>CPU</dt><dd>{score.cpu}</dd></div>
          </dl>
        </div>
        <div className="winter-cabinet" ref={cabinet} tabIndex={0} data-playing={status === 'playing'} aria-label="Air hockey rink. Drag or use arrow keys to move."
          onKeyDown={onKeyDown} onKeyUp={(event) => keys.current.delete(event.key.toLowerCase())}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) release() }}
        >
          <div className="winter-stage hockey-stage">
            <canvas ref={canvas} className={status === 'playing' ? 'touch-none' : undefined} style={{ aspectRatio: `${W} / ${H}` }}
              aria-hidden="true" onPointerDown={startPointer} onPointerMove={movePointer}
              onPointerUp={stopPointer} onPointerCancel={stopPointer} onLostPointerCapture={stopPointer} />
            {status === 'ready' && <Overlay>
              <p className="text-3xl" aria-hidden="true">🏒</p><h2 className="mt-2 text-lg font-bold">Face-off</h2>
              <p className="mt-1 text-sm text-neutral-c">You versus {opponent.name}. First to three goals.</p>
              <div className="winter-result"><PrimaryButton onClick={() => start()}><Play size={17} /> Start match</PrimaryButton></div>
            </Overlay>}
            {status === 'paused' && <Overlay><h2 className="text-lg font-bold">Paused</h2><div className="winter-result">
              <PrimaryButton onClick={resume}><Play size={17} /> Resume</PrimaryButton><AllGameLink />
            </div></Overlay>}
            {status === 'over' && <Overlay>
              <div className="hockey-result">
                <Trophy size={28} className="mx-auto" aria-hidden="true" />
                <h2>{won ? 'You won the match!' : `${opponent.name} wins`}</h2>
                <p className="hockey-result-score" aria-label={`You ${score.you}, CPU ${score.cpu}`}><span>{score.you}</span><span aria-hidden="true">–</span><span>{score.cpu}</span></p>
                <GameResultActions onReplay={() => start()}>
                  {won && opponentIndex + 1 < OPPONENTS.length && <PrimaryButton onClick={() => start(opponentIndex + 1)}>Next opponent <ChevronRight size={17} /></PrimaryButton>}
                </GameResultActions>
              </div>
            </Overlay>}
          </div>
          {status === 'playing' && <div className="hockey-play-controls"><PauseButton onPause={() => { pause(); cabinet.current?.focus() }} /></div>}
        </div>
      </div>
    </GameShell>
  )
}
