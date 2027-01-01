// The player's name, kept in this browser only. Scores are stored per name, so
// friends who share one device can play against each other.

export const HOLIDAY_HOME_PATH = '/'

const NAME_KEY = 'holiday:player'
export const DEFAULT_PLAYER = 'Guest'
export const MAX_NAME = 20

export function getPlayer(): string {
  try {
    return localStorage.getItem(NAME_KEY)?.trim().slice(0, MAX_NAME) || DEFAULT_PLAYER
  } catch {
    return DEFAULT_PLAYER
  }
}

export function setPlayer(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim().slice(0, MAX_NAME))
  } catch {
    // Storage blocked: the player stays "Guest".
  }
}
