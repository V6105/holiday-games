import { EMOJI_FONT, UI_FONT, roundRect } from '../shared'
import {
  BALL_RADIUS, FLIPPER_LENGTH, FLIPPER_RADIUS, PIVOTS, RAILS, SLINGS, TABLE_HEIGHT, TABLE_WIDTH, TARGETS,
  flipperTip, launcherPosition, type PinballTable, type Point,
} from './physics'

const W = TABLE_WIDTH
const H = TABLE_HEIGHT

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
}

function line(ctx: CanvasRenderingContext2D, a: Point, b: Point) {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

function drawRails(ctx: CanvasRenderingContext2D) {
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [width, color] of [[9, '#040a19'], [5, '#42678d'], [2, '#b8d6ef']] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    for (const [start, end] of RAILS) line(ctx, start, end)
  }
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#628aa8'
  ctx.setLineDash([5, 8])
  line(ctx, { x: 405, y: 260 }, { x: 405, y: 524 })
  ctx.setLineDash([])
  for (const [width, color] of [[7, '#392742'], [3, '#f29bbb']] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    for (const [start, end] of SLINGS) line(ctx, start, end)
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, W, H)
  sky.addColorStop(0, '#112a43')
  sky.addColorStop(0.55, '#11233d')
  sky.addColorStop(1, '#070d20')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  const glow = ctx.createRadialGradient(216, 152, 15, 216, 170, 278)
  glow.addColorStop(0, '#2a6b755c')
  glow.addColorStop(1, '#2a6b7500')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 56; i += 1) {
    const x = 35 + (i * 131) % 350
    const y = 31 + (i * 79) % 537
    circle(ctx, x, y, 0.7 + (i % 5) / 4)
    ctx.fillStyle = i % 4 ? '#d6edff26' : '#d6edff75'
    ctx.fill()
  }

  ctx.save()
  ctx.translate(215, 343)
  ctx.rotate(-0.09)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = '#7dd2d442'
  ctx.lineWidth = 1.3
  roundRect(ctx, -129, -54, 258, 105, 17)
  ctx.stroke()
  ctx.strokeStyle = '#3c5f7b80'
  roundRect(ctx, -120, -46, 240, 89, 12)
  ctx.stroke()
  ctx.fillStyle = '#b6eae66e'
  ctx.font = '800 28px Georgia, serif'
  ctx.fillText('NORTH POLE', 0, -12)
  ctx.fillStyle = '#9bd5e36e'
  ctx.font = `700 13px ${UI_FONT}`
  ctx.fillText('✦   P I N B A L L   ✦', 0, 20)
  ctx.restore()

  ctx.fillStyle = '#050c1b'
  roundRect(ctx, 158, 574, 115, 48, 15)
  ctx.fill()
  ctx.fillStyle = '#cde5f67e'
  ctx.font = `700 10px ${UI_FONT}`
  ctx.textAlign = 'center'
  ctx.fillText('DRAIN', 215, 611)
  ctx.fillText('LAUNCH', 405, 592, 25)
  drawRails(ctx)

  const lightColors = ['#fc7ca1', '#87e7df', '#f9c778']
  for (let i = 0; i < 10; i += 1) {
    for (const x of [28, 381]) {
      circle(ctx, x, 225 + i * 19, 2.5)
      ctx.fillStyle = lightColors[i % lightColors.length]
      ctx.fill()
    }
  }
}

function drawTargets(ctx: CanvasRenderingContext2D, table: PinballTable) {
  TARGETS.forEach((target, index) => {
    const active = Boolean(table.targetMask & (1 << index))
    const { x, y, radius, color, glyph } = target
    const outer = radius + (table.flash[index] > 0 ? 6 : 3)
    ctx.save()
    ctx.shadowColor = color
    ctx.shadowBlur = active ? 16 : 6
    circle(ctx, x, y, outer)
    ctx.fillStyle = active ? color : '#45647c'
    ctx.fill()
    ctx.restore()

    const gradient = ctx.createRadialGradient(x - 8, y - 10, 5, x, y, radius)
    gradient.addColorStop(0, active ? '#466d7c' : '#24445b')
    gradient.addColorStop(1, '#102338')
    circle(ctx, x, y, radius - 1)
    ctx.fillStyle = gradient
    ctx.fill()
    circle(ctx, x, y, radius - 6)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `700 26px ${EMOJI_FONT}, ${UI_FONT}`
    ctx.fillText(glyph, x, y + 1)
  })
}

function drawBall(ctx: CanvasRenderingContext2D, { x, y }: Point) {
  ctx.save()
  ctx.shadowColor = '#d9f9ff'
  ctx.shadowBlur = 7
  circle(ctx, x, y, BALL_RADIUS)
  const shine = ctx.createRadialGradient(x - 3, y - 4, 1, x, y, BALL_RADIUS)
  shine.addColorStop(0, '#fff')
  shine.addColorStop(0.42, '#d7edf8')
  shine.addColorStop(1, '#6e86b2')
  ctx.fillStyle = shine
  ctx.fill()
  ctx.restore()
}

function drawFlippers(ctx: CanvasRenderingContext2D, table: PinballTable) {
  for (const side of ['left', 'right'] as const) {
    const pivot = PIVOTS[side]
    const tip = flipperTip(side, table.flippers[side])
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#36192a'
    ctx.lineWidth = (FLIPPER_RADIUS + 2) * 2
    line(ctx, pivot, tip)
    const candy = ctx.createLinearGradient(pivot.x, pivot.y, tip.x, tip.y)
    for (let i = 0; i <= 6; i += 1) {
      const position = i / 6
      candy.addColorStop(position, i % 2 ? '#ffd3df' : '#eb608a')
      candy.addColorStop(Math.min(1, position + 0.078), i % 2 ? '#ffd3df' : '#eb608a')
    }
    ctx.strokeStyle = candy
    ctx.lineWidth = FLIPPER_RADIUS * 2
    line(ctx, pivot, tip)
    circle(ctx, pivot.x, pivot.y, Math.max(4, FLIPPER_LENGTH / 14))
    ctx.fillStyle = '#fff2f7'
    ctx.fill()
  }
}

export function createTablePainter() {
  let panel: HTMLCanvasElement | null = null

  return function draw(ctx: CanvasRenderingContext2D, table: PinballTable) {
    const { width, height } = ctx.canvas
    if (!panel || panel.width !== width || panel.height !== height) {
      panel = document.createElement('canvas')
      panel.width = width
      panel.height = height
      const background = panel.getContext('2d')
      if (background) {
        background.setTransform(width / W, 0, 0, height / H, 0, 0)
        drawBackdrop(background)
      }
    }
    ctx.drawImage(panel, 0, 0, W, H)
    drawTargets(ctx, table)
    drawFlippers(ctx, table)
    if (table.phase === 'serve') drawBall(ctx, launcherPosition())
    for (const ball of table.balls) drawBall(ctx, ball)
    for (const spark of table.sparks) {
      ctx.save()
      ctx.globalAlpha = Math.min(1, spark.ms / 250)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `850 16px ${UI_FONT}`
      ctx.lineWidth = 4
      ctx.strokeStyle = '#0d1c31'
      ctx.strokeText(spark.label, spark.x, spark.y)
      ctx.fillStyle = spark.color
      ctx.fillText(spark.label, spark.x, spark.y)
      ctx.restore()
    }
  }
}
