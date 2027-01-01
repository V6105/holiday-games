export const FLIGHT_WIDTH = 820
export const FLIGHT_HEIGHT = 500
export const FLIGHT_DURATION = 90_000
const RECOVERY_TIME = 1050

export type Point = { x: number; y: number }
export type FlightInput = Point & { brake: boolean }
type Outcome = 'landed' | 'fuel' | 'storm'

export const BASE = { name: 'Base camp', x: 112, y: 393, radius: 46 }
export const RESCUE_SITES = [
  { name: 'Pine Ridge', x: 228, y: 185, radius: 35 },
  { name: 'Frozen Lake', x: 398, y: 371, radius: 35 },
  { name: 'Aurora Pass', x: 507, y: 131, radius: 35 },
  { name: 'North Lookout', x: 704, y: 270, radius: 35 },
] as const
export const WIND_ZONES = [
  { x: 334, y: 167, radius: 123, heading: .15 },
  { x: 598, y: 322, radius: 138, heading: -1.05 },
] as const

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const distance = (first: Point, second: Point) => Math.hypot(first.x - second.x, first.y - second.y)

export function windAt(point: Point, elapsed: number): Point {
  const phase = elapsed / 1800
  let x = 12 * Math.sin(phase)
  let y = 7 * Math.cos(phase * .8)
  for (const zone of WIND_ZONES) {
    const strength = Math.max(0, 1 - distance(point, zone) / zone.radius) * (65 + 32 * Math.cos(phase))
    x += Math.cos(zone.heading + phase * .3) * strength
    y += Math.sin(zone.heading + phase * .3) * strength
  }
  return { x, y }
}

export function newFlight() {
  return {
    position: { x: BASE.x, y: BASE.y },
    velocity: { x: 0, y: 0 },
    elapsed: 0,
    fuel: 100,
    heading: -.45,
    rescued: 0,
    contact: null as number | 'base' | null,
    hold: 0,
    landingSpeed: 0,
    outcome: null as Outcome | null,
  }
}

export type Flight = ReturnType<typeof newFlight>

export function rescuedCount(flight: Flight) {
  return RESCUE_SITES.filter((_, index) => flight.rescued & (1 << index)).length
}

export function landingBonus(flight: Flight) {
  return flight.outcome === 'landed' ? Math.round(240 - flight.landingSpeed * 5) : 0
}

export function flightScore(flight: Flight) {
  if (flight.outcome !== 'landed') return 0
  return rescuedCount(flight) * 500 + landingBonus(flight) + Math.round(flight.fuel * 2)
}

export function steerToward(position: Point, target: Point): Point {
  const dx = target.x - position.x
  const dy = target.y - position.y
  const scale = Math.max(57, Math.hypot(dx, dy))
  return { x: dx / scale, y: dy / scale }
}

export function advanceFlight(flight: Flight, input: FlightInput, dt: number, elapsed = dt) {
  if (flight.outcome) return
  const remaining = FLIGHT_DURATION - flight.elapsed
  const frame = Math.min(dt, remaining)
  const seconds = frame / 1000
  flight.elapsed += Math.min(elapsed, remaining)
  const thrust = Math.min(Math.hypot(input.x, input.y), 1)
  const factor = Math.max(Math.hypot(input.x, input.y), 1)
  const wind = windAt(flight.position, flight.elapsed)
  const friction = Math.exp(-(input.brake ? 6.8 : 1.55) * seconds)
  const power = input.brake ? 0 : 170
  const { velocity, position } = flight
  velocity.x = (velocity.x + (input.x / factor * power + wind.x) * seconds) * friction
  velocity.y = (velocity.y + (input.y / factor * power + wind.y) * seconds) * friction
  const rawX = position.x + velocity.x * seconds
  const rawY = position.y + velocity.y * seconds
  position.x = clamp(rawX, 22, FLIGHT_WIDTH - 22)
  position.y = clamp(rawY, 22, FLIGHT_HEIGHT - 22)
  if (position.x !== rawX) velocity.x = 0
  if (position.y !== rawY) velocity.y = 0
  const speed = Math.hypot(velocity.x, velocity.y)
  if (speed > 8) {
    const direction = Math.atan2(velocity.y, velocity.x)
    const change = Math.atan2(Math.sin(direction - flight.heading), Math.cos(direction - flight.heading))
    flight.heading += change * Math.min(1, seconds * 9)
  }
  flight.fuel = Math.max(0, flight.fuel - seconds * (.74 + (input.brake ? .13 : thrust * .88)))

  const site = RESCUE_SITES.findIndex((target, index) => !(flight.rescued & (1 << index)) && distance(position, target) <= target.radius)
  const returning = flight.rescued !== 0 && distance(position, BASE) <= BASE.radius
  const contact = returning && speed <= 24 ? 'base' : site >= 0 && speed <= 36 ? site : null
  if (contact !== flight.contact) {
    flight.contact = contact
    flight.hold = 0
    if (contact === 'base') flight.landingSpeed = speed
  }
  if (contact !== null) {
    flight.hold += frame
    if (flight.hold >= RECOVERY_TIME) {
      if (contact === 'base') flight.outcome = 'landed'
      else {
        flight.rescued |= 1 << contact
        flight.hold = 0
        flight.contact = null
      }
    }
  }
  if (!flight.outcome && flight.fuel === 0) flight.outcome = 'fuel'
  if (!flight.outcome && flight.elapsed >= FLIGHT_DURATION) flight.outcome = 'storm'
}

export function recoveryProgress(flight: Flight) {
  return clamp(flight.hold / RECOVERY_TIME, 0, 1)
}
