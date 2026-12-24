/**
 * The map behind every documentation page. Its four lines are the sidebar's
 * four groups, and all pages lie along it in reading order, one column each, so
 * going to the next page moves the view on by one stop.
 */
import { track } from "./track";

export const PITCH = 240;
export const HEIGHT = 160;

/** Heights a line can run at. The first and last are out of view. */
const LANES = [-40, 28, 64, 100, 136, 200];

/*
 * The lane of each line in each column. A group's own line runs at 3 along its
 * pages, so the stop you are at is always at the same height.
 */
const ROUTES = [
  "33311102112123333211",
  "11233330221001112332",
  "22112113331444440123",
  "44555442403333321044",
];

export const LINE_COUNT = ROUTES.length;
export const WIDTH = (ROUTES[0].length + 5) * PITCH;

const laneAt = (line: number, column: number) =>
  LANES[Number(ROUTES[line][column % ROUTES[line].length])];

/** Runs level through every stop and changes lanes halfway between two. */
function route(line: number) {
  const corners: [number, number][] = [[-PITCH, laneAt(line, 0)]];
  for (let column = 1; column < WIDTH / PITCH; column++) {
    const from = laneAt(line, column - 1);
    const to = laneAt(line, column);
    if (from === to) continue;
    const middle = (column - 0.5) * PITCH;
    const half = Math.abs(to - from) / 2;
    corners.push([middle - half, from], [middle + half, to]);
  }
  corners.push([WIDTH, corners[corners.length - 1][1]]);
  return track(corners, 22).path;
}

export const routes = ROUTES.map((_, line) => route(line));

export const stop = (line: number, column: number) => ({
  x: column * PITCH,
  y: laneAt(line, column),
});
