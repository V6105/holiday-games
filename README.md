# Holiday Games: Jingle Town

21 small holiday games behind the doors of a snowy village.

**[Play now](https://v6105.github.io/holiday-games/)**

![Jingle Town, a snowy village where each building opens a game](screenshot.png)

## The games

- **Arcade:** Gift Catcher, Sleigh Run, Gift Stack, Ornament Pop, Snowball Toss, Jingle Beat, Find Santa, Candy Tilt, North Pole Pinball, Reindeer Rally, Ice Rink Showdown, Aurora Rescue
- **Puzzles:** Memory Match, Slide Puzzle, Title Detective, Route Planner, The Missing Gift, Frosted Blueprint, Wrap It Right, Santa's Workshop
- **Just for fun:** Decorate the Tree

## How it is built

- React, TypeScript, Vite and Tailwind CSS. The action games draw on Canvas.
- The village is drawn in code, with no image downloads.
- Each game loads only when it is opened, and pauses when the tab is hidden.
- Scores and the Top 3 stay in your browser. Change the player name to play against a friend on the same device.

## Run it

```
npm install
npm run dev
```

GitHub Actions builds and publishes the site after every change (`.github/workflows/pages.yml`).
