import { roundRect, UI_FONT } from '../shared'
import { BASE, FLIGHT_HEIGHT, FLIGHT_WIDTH, RESCUE_SITES, WIND_ZONES, recoveryProgress, windAt, type Flight } from './auroraRescueEngine'

const W = FLIGHT_WIDTH
const H = FLIGHT_HEIGHT
type Context = CanvasRenderingContext2D

function dot(ctx: Context, x: number, y: number, radius: number, color: string | CanvasGradient) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

function polygon(ctx: Context, points: readonly (readonly [number, number])[], color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function paintLandscape(ctx: Context) {
  const sky = ctx.createLinearGradient(0, 0, W * .8, H)
  sky.addColorStop(0, '#111735')
  sky.addColorStop(.5, '#1a3457')
  sky.addColorStop(1, '#153c54')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  const glow = ctx.createLinearGradient(0, 0, W, 0)
  glow.addColorStop(0, '#72d8fb00')
  glow.addColorStop(.35, '#6bebcb99')
  glow.addColorStop(.63, '#9d9cf18f')
  glow.addColorStop(1, '#a9a0f22c')
  ctx.strokeStyle = glow
  for (const [offset, width] of [[-16, 31], [3, 17], [18, 5]]) {
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(-32, 115 + offset)
    ctx.bezierCurveTo(156, 21 + offset, 268, 115 + offset, 415, 67 + offset)
    ctx.bezierCurveTo(553, 19 + offset, 655, 35 + offset, 860, 112 + offset)
    ctx.stroke()
  }
  for (let i = 0; i < 150; i++) {
    const x = (i * 173 + 11) % W
    const y = (i * 119 + 17) % H
    dot(ctx, x, y, .65 + (i % 4) * .32, i % 8 ? '#c5e8ff55' : '#e0f5ffc4')
  }
  polygon(ctx, [[0, 304], [69, 177], [128, 243], [167, 276], [277, 481], [0, H]], '#223f62')
  polygon(ctx, [[26, 252], [69, 177], [128, 243], [91, 220], [76, 225], [63, 214]], '#7ba8c393')
  polygon(ctx, [[W, 190], [746, 105], [673, 194], [624, 217], [733, 259], [W, 277]], '#254766')
  polygon(ctx, [[725, 134], [746, 105], [799, 170], [759, 155], [749, 161], [738, 146]], '#9ac5d7a0')
  polygon(ctx, [[349, H], [431, 445], [486, 410], [570, 455], [627, 434], [702, 475], [W, 444], [W, H]], '#234963')
  ctx.beginPath()
  ctx.ellipse(411, 367, 119, 59, -.22, 0, Math.PI * 2)
  ctx.fillStyle = '#4087a66b'
  ctx.fill()
  ctx.strokeStyle = '#8dd6ea55'
  ctx.lineWidth = 3
  ctx.stroke()
  for (let i = 0; i < 30; i++) {
    const x = 12 + (i * 87) % 794
    const y = 123 + (i * 193) % 360
    const size = 6 + (i % 4) * 3
    if (Math.hypot(x - BASE.x, y - BASE.y) < 65 || RESCUE_SITES.some(site => Math.hypot(x - site.x, y - site.y) < 46)) continue
    polygon(ctx, [[x, y - size], [x + size * .56, y + size], [x - size * .56, y + size]], '#366f77')
    polygon(ctx, [[x, y - size], [x + size * .22, y], [x - size * .3, y - 1]], '#a8e0d79c')
  }
}

function paintWind(ctx: Context, elapsed: number) {
  ctx.lineCap = 'round'
  for (const zone of WIND_ZONES) {
    const { x, y, radius } = zone
    const haze = ctx.createRadialGradient(x, y, 0, x, y, radius)
    haze.addColorStop(0, '#83d6f023')
    haze.addColorStop(1, '#83d6f000')
    dot(ctx, x, y, radius, haze)
    const wind = windAt(zone, elapsed)
    const angle = Math.atan2(wind.y, wind.x)
    ctx.strokeStyle = '#9be4fc55'
    ctx.lineWidth = 1.75
    for (let index = 0; index < 8; index++) {
      const offset = (index * 33 + elapsed * .026) % 126 - 63
      const side = (index * 27 % 82) - 41
      ctx.save()
      ctx.translate(x + Math.cos(angle) * offset - Math.sin(angle) * side, y + Math.sin(angle) * offset + Math.cos(angle) * side)
      ctx.rotate(angle)
      ctx.beginPath()
      ctx.moveTo(-10, 0)
      ctx.lineTo(12, 0)
      ctx.lineTo(7, -4)
      ctx.moveTo(12, 0)
      ctx.lineTo(7, 4)
      ctx.stroke()
      ctx.restore()
    }
  }
}

function paintBeacon(ctx: Context, target: typeof BASE, color: string, title: string, progress: number, finished: boolean, compact: boolean) {
  const { x, y, radius } = target
  dot(ctx, x, y, radius, '#0f233bb9')
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.setLineDash([5, 6])
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  if (progress > 0) {
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(x, y, radius + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress)
    ctx.stroke()
  }
  ctx.fillStyle = color
  const fontSize = compact ? 31 : radius === BASE.radius ? 23 : 19
  ctx.font = `800 ${fontSize}px ${UI_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(finished ? '✓' : title, x, y)
  if (compact) return
  ctx.font = `750 16px ${UI_FONT}`
  ctx.strokeStyle = '#0d2038'
  ctx.lineWidth = 4
  ctx.strokeText(target.name, x, y + radius + 15)
  ctx.fillStyle = finished ? '#b2c8d8' : '#effbff'
  ctx.fillText(target.name, x, y + radius + 15)
}

function paintGlider(ctx: Context, flight: Flight) {
  const { x, y } = flight.position
  const velocity = Math.hypot(flight.velocity.x, flight.velocity.y)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(flight.heading)
  ctx.shadowColor = '#6cf5e7'
  ctx.shadowBlur = 12
  if (velocity > 34) {
    const trail = ctx.createLinearGradient(-46, 0, -8, 0)
    trail.addColorStop(0, '#7efee700')
    trail.addColorStop(1, '#7efee7bb')
    ctx.fillStyle = trail
    roundRect(ctx, -42, -2, 34, 4, 2)
    ctx.fill()
  }
  polygon(ctx, [[23, 0], [2, -7], [-13, -22], [-20, -22], [-14, -5], [-21, -3], [-21, 3], [-14, 5], [-20, 22], [-13, 22], [2, 7]], '#92f5dd')
  ctx.shadowBlur = 0
  polygon(ctx, [[22, 0], [1, -5], [-12, -4], [-12, 4], [1, 5]], '#f2fff9')
  polygon(ctx, [[10, 0], [-4, -3], [-4, 3]], '#296077')
  dot(ctx, -16, -18, 2.4, '#ffd3a6')
  dot(ctx, -16, 18, 2.4, '#ff9fc9')
  ctx.restore()
}

export function createFlightPainter() {
  let landscape: HTMLCanvasElement | undefined
  return (ctx: Context, flight: Flight) => {
    const { width, height } = ctx.canvas
    if (landscape?.width !== width || landscape?.height !== height) {
      landscape = document.createElement('canvas')
      landscape.width = width
      landscape.height = height
      const background = landscape.getContext('2d')
      if (background) {
        background.scale(width / W, height / H)
        paintLandscape(background)
      }
    }
    ctx.drawImage(landscape, 0, 0, W, H)
    paintWind(ctx, flight.elapsed)
    const compact = ctx.canvas.clientWidth < 510
    paintBeacon(ctx, BASE, '#8df3d7', 'BASE', flight.contact === 'base' ? recoveryProgress(flight) : 0, false, compact)
    RESCUE_SITES.forEach((site, index) => {
      const rescued = Boolean(flight.rescued & (1 << index))
      paintBeacon(ctx, site, rescued ? '#83d6bf' : '#ffd18d', String(index + 1), flight.contact === index ? recoveryProgress(flight) : 0, rescued, compact)
    })
    paintGlider(ctx, flight)
  }
}
