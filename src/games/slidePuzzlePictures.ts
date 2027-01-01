import { roundRect } from './shared'

export const PICTURE = 600

export const PUZZLES = [
  { id: 'gifts', name: 'Christmas Gifts', size: 3, steps: 7, distance: 7 },
  { id: 'snowman', name: 'Snowman at Sunrise', size: 3, steps: 15, distance: 11 },
  { id: 'tree', name: 'Christmas Tree', size: 3, steps: 80, distance: 15 },
  { id: 'cottage', name: 'Gingerbread Cottage', size: 4, steps: 48, distance: 25 },
  { id: 'train', name: 'North Pole Express', size: 4, steps: 100, distance: 38 },
  { id: 'aurora', name: 'Northern Lights', size: 5, steps: 180, distance: 61 },
] as const

export type Puzzle = (typeof PUZZLES)[number]
type Scene = Exclude<Puzzle['id'], 'tree'>
type Context = CanvasRenderingContext2D

function circle(ctx: Context, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

function shape(ctx: Context, color: string, points: [number, number][]) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function box(ctx: Context, x: number, y: number, w: number, h: number, color: string, radius = 8) {
  ctx.fillStyle = color
  roundRect(ctx, x, y, w, h, radius)
  ctx.fill()
}

function winterSky(ctx: Context, top: string, horizon: string, seed: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, PICTURE)
  sky.addColorStop(0, top)
  sky.addColorStop(0.82, horizon)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, PICTURE, PICTURE)

  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 160; i++) {
    const x = random() * PICTURE
    const y = random() * PICTURE
    circle(ctx, x, y, 0.7 + random() * 2.8, i % 6 === 0 ? '#fff5cf' : '#ffffff91')
  }
}

function snowbank(ctx: Context, color: string, left: number, center: number, right: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, left)
  ctx.bezierCurveTo(200, center, 380, center, 600, right)
  ctx.lineTo(600, 600)
  ctx.lineTo(0, 600)
  ctx.fill()
}

function pine(ctx: Context, x: number, y: number, height: number, color: string, snow: string) {
  box(ctx, x - height * 0.045, y - height * 0.28, height * 0.09, height * 0.28, '#50334a', 2)
  for (const [start, end, width] of [[1, 0.55, 0.23], [0.78, 0.30, 0.31], [0.56, 0.12, 0.37]]) {
    const top = y - height * start
    const bottom = y - height * end
    const half = height * width
    shape(ctx, color, [[x, top], [x + half, bottom], [x - half, bottom]])
    shape(ctx, snow, [[x, top], [x + half * 0.54, (top + bottom) / 2], [x - half * 0.45, (top + bottom) / 2 + 3]])
  }
}

function gift(ctx: Context, x: number, y: number, w: number, h: number, color: string, ribbon: string) {
  box(ctx, x, y, w, h, color)
  box(ctx, x - 4, y, w + 8, h * 0.22, '#ffffff38')
  ctx.fillStyle = '#27184635'
  ctx.fillRect(x + w * 0.82, y + h * 0.22, w * 0.18, h * 0.78)
  ctx.fillStyle = ribbon
  ctx.fillRect(x + w * 0.44, y, w * 0.12, h)
  ctx.strokeStyle = ribbon
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(x + w / 2, y + 2)
  ctx.bezierCurveTo(x - 10, y - h * 0.5, x + w / 2, y - h * 0.44, x + w / 2, y + 2)
  ctx.bezierCurveTo(x + w / 2, y - h * 0.46, x + w + 15, y - h * 0.53, x + w / 2, y + 2)
  ctx.stroke()
}

function drawGifts(ctx: Context) {
  winterSky(ctx, '#3d104d', '#d76d7d', 13)
  ctx.strokeStyle = '#fbd38c'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, 55)
  ctx.quadraticCurveTo(300, 216, 600, 44)
  ctx.stroke()
  for (const [x, y] of [[40, 75], [128, 109], [214, 129], [302, 132], [390, 124], [474, 100], [558, 65]]) {
    circle(ctx, x, y + 9, 14, '#fde68a45')
    circle(ctx, x, y + 9, 7, '#fff0a6')
  }
  snowbank(ctx, '#ebc1d5', 474, 362, 450)
  snowbank(ctx, '#ffe8db', 526, 491, 497)
  gift(ctx, 48, 284, 183, 188, '#ed5e66', '#ffd980')
  gift(ctx, 222, 225, 180, 239, '#427eae', '#ffdd9a')
  gift(ctx, 401, 299, 145, 187, '#7d459d', '#ffc57c')
  gift(ctx, 123, 426, 183, 127, '#328d7b', '#ffcdb2')
  gift(ctx, 332, 424, 156, 116, '#dd6b37', '#ffe5a3')
}

function drawSnowman(ctx: Context) {
  winterSky(ctx, '#3a537b', '#edb79d', 23)
  circle(ctx, 146, 150, 71, '#ffd6ac44')
  circle(ctx, 146, 150, 52, '#fff0bd')
  snowbank(ctx, '#a6bdde', 378, 265, 396)
  pine(ctx, 82, 488, 200, '#4b6488', '#bccfea')
  pine(ctx, 511, 470, 255, '#3f5b7a', '#cbdcfa')
  snowbank(ctx, '#e2efff', 489, 375, 465)
  circle(ctx, 303, 433, 113, '#c3d9f3')
  circle(ctx, 294, 420, 98, '#edf7ff')
  circle(ctx, 294, 303, 82, '#d8eafe')
  circle(ctx, 291, 230, 67, '#fffaf4')
  box(ctx, 246, 123, 99, 73, '#293654')
  box(ctx, 246, 162, 99, 20, '#cb4966', 2)
  box(ctx, 220, 177, 145, 23, '#273953', 11)
  circle(ctx, 271, 228, 5, '#293654')
  circle(ctx, 311, 225, 5, '#293654')
  shape(ctx, '#ef8b38', [[291, 233], [347, 248], [286, 250]])
  box(ctx, 227, 279, 126, 30, '#cb4966', 12)
  shape(ctx, '#b94160', [[307, 295], [342, 290], [373, 377], [339, 386]])
  for (const y of [338, 380, 426]) circle(ctx, 288, y, 7, '#42526a')
}

function drawCottage(ctx: Context) {
  winterSky(ctx, '#4b2e65', '#e1a0a0', 31)
  circle(ctx, 444, 116, 49, '#fff2c3')
  pine(ctx, 531, 473, 254, '#3f6982', '#e0cdee')
  pine(ctx, 82, 471, 206, '#5e6586', '#ecd8ed')
  snowbank(ctx, '#f4e1e7', 478, 390, 464)
  box(ctx, 138, 266, 328, 232, '#b95c42', 16)
  box(ctx, 381, 181, 47, 83, '#9f493c')
  shape(ctx, '#884154', [[83, 298], [295, 150], [524, 287], [455, 313], [142, 320]])
  shape(ctx, '#fff6e8', [[85, 289], [293, 139], [529, 275], [510, 299], [293, 173], [111, 313]])
  box(ctx, 257, 353, 88, 145, '#743e59', 25)
  circle(ctx, 321, 427, 6, '#ffe5a3')
  for (const x of [170, 367]) {
    box(ctx, x, 336, 61, 65, '#fff0b0', 10)
    ctx.fillStyle = '#d68b59'
    ctx.fillRect(x + 28, 336, 5, 65)
    ctx.fillRect(x, 366, 61, 5)
  }
  for (let i = 0; i < 11; i++) circle(ctx, 148 + i * 30, 313, 7, i % 2 ? '#f4b2c3' : '#fed98f')
  shape(ctx, '#d8a5b4', [[263, 504], [341, 504], [436, 600], [181, 600]])
  for (const [x, y] of [[125, 490], [158, 545], [467, 495], [434, 551]]) {
    box(ctx, x - 4, y - 29, 8, 31, '#fdf2ee', 4)
    circle(ctx, x, y - 38, 12, '#cf4e65')
    circle(ctx, x - 3, y - 40, 4, '#ffe5ed')
  }
}

function drawTrain(ctx: Context) {
  winterSky(ctx, '#1d315e', '#755198', 41)
  circle(ctx, 89, 87, 36, '#ffe4b8')
  shape(ctx, '#494b84', [[0, 348], [145, 178], [234, 268], [331, 137], [480, 298], [534, 195], [600, 284], [600, 448], [0, 448]])
  shape(ctx, '#dee7ff', [[242, 255], [331, 137], [422, 235], [338, 210], [310, 233], [293, 215]])
  snowbank(ctx, '#9eacd8', 415, 315, 427)
  pine(ctx, 543, 457, 205, '#425980', '#c5d4f7')
  snowbank(ctx, '#d9e7ff', 526, 445, 491)
  for (const [x, y, r] of [[454, 289, 16], [464, 258, 23], [431, 228, 27], [384, 207, 34]]) circle(ctx, x, y, r, '#fdf4ec85')
  box(ctx, 29, 423, 514, 20, '#493b5d')
  box(ctx, 49, 341, 159, 88, '#428985')
  box(ctx, 36, 328, 181, 22, '#265a73')
  box(ctx, 230, 310, 134, 120, '#ac3d64')
  box(ctx, 217, 294, 163, 24, '#672c60')
  box(ctx, 261, 329, 72, 56, '#ffd791')
  box(ctx, 354, 346, 150, 83, '#d65768', 27)
  box(ctx, 438, 306, 35, 49, '#742f5a')
  box(ctx, 429, 300, 52, 14, '#9f4d73')
  circle(ctx, 494, 371, 18, '#fff0af')
  for (const x of [73, 122, 171]) box(ctx, x, 362, 23, 40, '#ffdfa0', 4)
  for (const [x, r] of [[79, 24], [173, 24], [280, 32], [366, 32], [451, 27]]) {
    circle(ctx, x, 452, r, '#3b3859')
    circle(ctx, x, 452, r * 0.55, '#a86984')
    circle(ctx, x, 452, 5, '#f9cd9d')
  }
  for (const y of [489, 503]) box(ctx, 0, y, 600, 4, '#667398', 2)
  snowbank(ctx, '#f4f5ff', 561, 553, 536)
}

function drawAurora(ctx: Context) {
  winterSky(ctx, '#101c45', '#357499', 53)
  circle(ctx, 484, 124, 36, '#fff4c5')
  const glow = ctx.createLinearGradient(0, 50, 470, 340)
  glow.addColorStop(0, '#3ed9bd00')
  glow.addColorStop(0.42, '#84efd2dc')
  glow.addColorStop(0.73, '#69b6f19c')
  glow.addColorStop(1, '#aa95ee22')
  ctx.strokeStyle = glow
  ctx.lineCap = 'round'
  for (const [offset, width] of [[-17, 25], [8, 17], [20, 8]]) {
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(-20, 88 + offset)
    ctx.bezierCurveTo(169, 268 + offset, 255, -35 + offset, 458, 74 + offset)
    ctx.quadraticCurveTo(578, 139 + offset, 630, 67 + offset)
    ctx.stroke()
  }
  shape(ctx, '#305881', [[0, 371], [109, 223], [204, 320], [335, 180], [482, 339], [561, 253], [600, 308], [600, 532], [0, 532]])
  shape(ctx, '#bfd7f4', [[235, 282], [335, 180], [422, 277], [340, 240], [311, 267], [289, 241]])
  shape(ctx, '#9cbddd', [[47, 307], [109, 223], [171, 288], [114, 267], [93, 286], [80, 265]])
  snowbank(ctx, '#4a8caf', 483, 379, 461)
  for (const [x, y, w] of [[212, 475, 111], [307, 502, 143], [125, 534, 164], [298, 561, 102], [52, 582, 104]]) box(ctx, x, y, w, 4, '#b5f1e483', 2)
  pine(ctx, 47, 538, 240, '#173c59', '#88bbd9')
  pine(ctx, 129, 511, 144, '#22516e', '#9fd2e4')
  pine(ctx, 541, 553, 247, '#173854', '#91bedd')
  pine(ctx, 469, 510, 159, '#21506a', '#9cc9df')
  snowbank(ctx, '#d7f0f8', 564, 629, 544)
}

export const drawSlidePuzzlePicture: Record<Scene, (ctx: Context) => void> = {
  gifts: drawGifts,
  snowman: drawSnowman,
  cottage: drawCottage,
  train: drawTrain,
  aurora: drawAurora,
}
