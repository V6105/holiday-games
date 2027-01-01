import CanvasGame, { BOARD_H, BOARD_W, drawPopups, movePopups, type Popup, type Point } from './CanvasGame'
import { UI_FONT, roundRect } from '../shared'

// Find Santa: a wanted card shows one face; find that exact person in the crowd.
// Everyone else differs from the card in at least one thing they wear.

type Person = { hat: string; coat: string; skin: string; beard: string; scarf: string; glasses: boolean }
type Member = Person & Point & { sway: number }
type Game = {
  over: boolean; score: number; round: number; time: number; roundTime: number
  wanted: Person; crowd: Member[]; target: number; columns: number
  /** Crowd position chosen with the keyboard; hidden until a key is used. */
  cursor: number; showCursor: boolean
  found: number; pause: number; popups: Popup[]; t: number
}

const HATS = ['#d8343f', '#2f8f63', '#3f6fd1', '#8a55c4', '#e08a2b']
const COATS = ['#d8343f', '#2f8f63', '#3f6fd1', '#8a55c4', '#e08a2b']
const SKINS = ['#f3cfae', '#d9a077', '#a86f47', '#74482f']
const BEARDS = ['', '#ffffff', '#6b4630', '#d98a3a']
const SCARVES = ['', '#ffd166', '#7ee0b5', '#ff9ac1']
const SANTA: Person = { hat: '#d8343f', coat: '#d8343f', skin: '#f3cfae', beard: '#ffffff', scarf: '', glasses: false }
const TOP = 92 // the wanted card sits above the crowd
const START_MS = 60_000

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
const same = (a: Person, b: Person) =>
  a.hat === b.hat && a.coat === b.coat && a.skin === b.skin && a.beard === b.beard && a.scarf === b.scarf && a.glasses === b.glasses

const stranger = (): Person => ({ hat: pick(HATS), coat: pick(COATS), skin: pick(SKINS), beard: pick(BEARDS), scarf: pick(SCARVES), glasses: Math.random() < 0.35 })

/** Someone who shares most things with the wanted person, but never everything. */
function lookAlike(wanted: Person, changes: number): Person {
  const other = { ...wanted }
  const fresh = stranger()
  // skin tone alone is hard to tell apart at this size, so it is never the only difference
  const parts = (['hat', 'coat', 'beard', 'scarf', 'glasses'] as const).slice().sort(() => Math.random() - 0.5)
  for (const part of parts.slice(0, changes)) {
    if (part === 'glasses') other.glasses = !wanted.glasses
    else {
      const options = { hat: HATS, coat: COATS, beard: BEARDS, scarf: SCARVES }[part].filter((value) => value !== wanted[part])
      other[part] = pick(options)
    }
  }
  if (changes > 1) other.skin = fresh.skin
  return other
}

/** Santa hides in rounds 1, 4, 7…; the rounds between ask for somebody else. */
export function newCrowd(round: number): Pick<Game, 'wanted' | 'crowd' | 'target' | 'columns'> {
  let wanted = SANTA
  if (round % 3 !== 1) while (same(wanted, SANTA)) wanted = stranger()
  const columns = Math.min(9, 4 + Math.ceil(round / 2))
  const rows = Math.min(7, 3 + Math.floor(round / 2))
  const cellW = (BOARD_W - 24) / columns
  const cellH = (BOARD_H - TOP - 8) / rows
  const count = columns * rows
  const target = Math.floor(Math.random() * count)
  const crowd = Array.from({ length: count }, (_, index): Member => {
    let person = wanted
    if (index !== target) {
      do person = Math.random() < Math.min(0.85, 0.3 + round * 0.07) ? lookAlike(wanted, round > 5 && Math.random() < 0.5 ? 1 : 2) : stranger()
      while (same({ ...person, skin: wanted.skin }, wanted))
    }
    return {
      ...person,
      x: 12 + cellW * ((index % columns) + 0.5) + (Math.random() - 0.5) * Math.max(0, cellW - 46),
      y: TOP + cellH * (Math.floor(index / columns) + 1) - 6 - Math.random() * Math.max(0, cellH - 72),
      sway: Math.random() * 6,
    }
  })
  return { wanted, crowd, target, columns }
}

function create(): Game {
  return { over: false, score: 0, round: 1, time: START_MS, roundTime: 0, ...newCrowd(1), cursor: 0, showCursor: false, found: 0, pause: 0, popups: [], t: 0 }
}

function choose(game: Game, index: number) {
  if (game.pause > 0) return
  const member = game.crowd[index]
  if (index === game.target) {
    const quick = Math.max(0, 100 - Math.floor(game.roundTime / 100))
    const points = 100 + game.round * 10 + quick
    game.score += points
    game.found += 1
    game.time = Math.min(START_MS, game.time + Math.max(1500, 5000 - game.round * 300))
    game.pause = 700
    game.popups.push({ x: member.x, y: member.y - 66, text: `Found! +${points}`, color: '#ffe08a', life: 900 })
  } else {
    game.time = Math.max(0, game.time - 4000)
    game.popups.push({ x: member.x, y: member.y - 66, text: '−4 s', color: '#ff9aa5', life: 900 })
  }
}

function step(game: Game, dt: number) {
  game.t += dt
  game.popups = movePopups(game.popups, dt)
  if (game.pause > 0) {
    // a short look at the right answer; the clock waits
    game.pause -= dt
    if (game.pause <= 0) {
      game.round += 1
      game.roundTime = 0
      Object.assign(game, newCrowd(game.round))
      game.cursor = Math.min(game.cursor, game.crowd.length - 1)
    }
    return
  }
  game.time -= dt
  game.roundTime += dt
  if (game.time <= 0) {
    game.time = 0
    game.over = true
  }
}

/** Drawn around the middle of the feet; about 40 wide and 64 tall. */
function drawPerson(ctx: CanvasRenderingContext2D, person: Person, x: number, y: number, scale = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  const shape = (color: string, path: () => void) => { ctx.fillStyle = color; ctx.beginPath(); path(); ctx.fill() }
  shape('#5f7aa83d', () => ctx.ellipse(0, 0, 18, 4, 0, 0, Math.PI * 2))
  shape('#2a2438', () => { ctx.rect(-10, -7, 8, 7); ctx.rect(2, -7, 8, 7) })
  shape(person.coat, () => { ctx.moveTo(-8, -31); ctx.lineTo(8, -31); ctx.lineTo(15, -6); ctx.lineTo(-15, -6) })
  ctx.strokeStyle = person.coat
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-9, -27); ctx.lineTo(-17, -15); ctx.moveTo(9, -27); ctx.lineTo(17, -15)
  ctx.stroke()
  shape('#2a2438', () => ctx.rect(-12.5, -18, 25, 4))
  shape('#ffd166', () => ctx.rect(-3, -19, 6, 6))
  shape(person.skin, () => ctx.arc(0, -39, 11, 0, Math.PI * 2))
  if (person.beard) shape(person.beard, () => { ctx.moveTo(-11, -39); ctx.quadraticCurveTo(-11, -23, 0, -21); ctx.quadraticCurveTo(11, -23, 11, -39); ctx.quadraticCurveTo(0, -32, -11, -39) })
  if (person.scarf) shape(person.scarf, () => { ctx.rect(-10, -31, 20, 5); ctx.rect(4, -29, 5, 13) })
  shape('#1f1a2c', () => { ctx.arc(-4, -40, 1.6, 0, Math.PI * 2); ctx.arc(4, -40, 1.6, 0, Math.PI * 2) })
  if (person.glasses) {
    ctx.strokeStyle = '#1f1a2c'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(-4.5, -40, 4, 0, Math.PI * 2); ctx.moveTo(8.5, -40); ctx.arc(4.5, -40, 4, 0, Math.PI * 2)
    ctx.stroke()
  }
  shape(person.hat, () => { ctx.moveTo(-11, -46); ctx.quadraticCurveTo(-4, -62, 13, -59); ctx.quadraticCurveTo(7, -55, 11, -46) })
  shape('#ffffff', () => { ctx.rect(-12, -48.5, 24, 5); ctx.arc(13, -58, 3.4, 0, Math.PI * 2) })
  ctx.restore()
}

function ring(ctx: CanvasRenderingContext2D, member: Point, color: string) {
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  roundRect(ctx, member.x - 24, member.y - 66, 48, 70, 14)
  ctx.stroke()
}

function draw(ctx: CanvasRenderingContext2D, game: Game) {
  ctx.fillStyle = '#e6eefb'
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
  ctx.fillStyle = '#d3e0f4'
  for (let i = 0; i < 26; i += 1) {
    ctx.beginPath()
    ctx.ellipse((i * 167) % BOARD_W, TOP + ((i * 97) % (BOARD_H - TOP)), 26, 6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const member of game.crowd) drawPerson(ctx, member, member.x, member.y + Math.sin(game.t / 420 + member.sway) * 1.5)
  if (game.pause > 0) ring(ctx, game.crowd[game.target], '#1f9d63')
  else if (game.showCursor) ring(ctx, game.crowd[game.cursor], '#c22836')

  ctx.fillStyle = '#173f3a'
  ctx.fillRect(0, 0, BOARD_W, TOP - 10)
  ctx.fillStyle = '#fff8ea'
  roundRect(ctx, 12, 7, 62, 70, 8)
  ctx.fill()
  drawPerson(ctx, game.wanted, 43, 73)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 22px ${UI_FONT}`
  ctx.fillText(same(game.wanted, SANTA) ? 'Find Santa!' : 'Find this helper!', 88, 38)
  ctx.font = `500 14px ${UI_FONT}`
  ctx.fillStyle = '#d3ece3'
  ctx.fillText('Check the hat, coat, beard, scarf and glasses.', 88, 60)
  drawPopups(ctx, game.popups)
}

function onPointer(game: Game, type: string, point: Point) {
  if (type !== 'down' || point.y < TOP - 10) return
  game.showCursor = false
  let nearest = -1
  let distance = 40 // taps on empty snow cost nothing
  game.crowd.forEach((member, index) => {
    const away = Math.hypot(member.x - point.x, (member.y - 32 - point.y) * 0.75)
    if (away < distance) { distance = away; nearest = index }
  })
  if (nearest >= 0) choose(game, nearest)
}

function onKey(game: Game, key: string, down: boolean, repeat: boolean) {
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -game.columns, ArrowDown: game.columns }[key]
  if (move === undefined && key !== ' ' && key !== 'Enter') return false
  if (!down) return true
  if (!game.showCursor) game.showCursor = true
  else if (move !== undefined) {
    const next = game.cursor + move
    const wraps = Math.abs(move) === 1 && Math.floor(next / game.columns) !== Math.floor(game.cursor / game.columns)
    if (next >= 0 && next < game.crowd.length && !wraps) game.cursor = next
  } else if (!repeat) choose(game, game.cursor)
  return true
}

export default function FindSanta() {
  return (
    <CanvasGame<Game>
      board="findSanta"
      title="Find Santa"
      emoji="🔎"
      subtitle="Holiday Corner · spot the wanted face in the crowd."
      label="Find Santa game area. Tap the person on the wanted card, or move with the arrow keys and press Enter."
      howTo={[
        'The card at the top shows who is hiding. Tap that exact person.',
        'Look-alikes have at least one thing different: hat, coat, beard, scarf or glasses.',
        <>Each find adds points and a few seconds. Faster finds score more.</>,
        <>A wrong pick costs <b>4 seconds</b>. The crowd grows every round.</>,
        <>Keyboard: <b>arrow keys</b> move, <b>Enter</b> picks, <b>Esc</b> pauses.</>,
      ]}
      intro={{ title: 'Who is hiding?', text: 'Find the person on the card before the minute runs out.' }}
      create={create}
      step={step}
      draw={draw}
      onPointer={onPointer}
      onKey={onKey}
      status={(game) => `${Math.ceil(game.time / 1000)} s · round ${game.round}`}
      summary={(game) => `${game.found} ${game.found === 1 ? 'person' : 'people'} found`}
    />
  )
}
