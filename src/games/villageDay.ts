// Date rules for the village page. Everything uses the player's own clock.

/** Christmas until it arrives, then New Year. */
export function nextCelebration(now: Date = new Date()): { label: string; at: Date } {
  const year = now.getFullYear()
  const christmas = new Date(year, 11, 25)
  return now < christmas
    ? { label: 'Christmas', at: christmas }
    : { label: 'New Year', at: new Date(year + 1, 0, 1) }
}
