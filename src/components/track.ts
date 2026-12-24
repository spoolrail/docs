type Point = [x: number, y: number];

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const size = ([x, y]: Point) => Math.hypot(x, y);
const along = (from: Point, to: Point, distance: number): Point => {
  const [x, y] = minus(to, from);
  const scale = distance / size([x, y]);
  return [from[0] + x * scale, from[1] + y * scale];
};
const round = (value: number) => Number(value.toFixed(3));

/**
 * Draws a line through its corners the way a network map does, with every bend
 * on the same radius. The length lets a message be timed to reach a stop.
 */
export function track(points: Point[], radius: number) {
  const last = points.length - 1;
  let from: Point = points[0];
  let path = `M${round(from[0])},${round(from[1])}`;
  let length = 0;

  for (let index = 1; index < last; index++) {
    const [before, corner, after] = points.slice(index - 1, index + 2);
    const [ax, ay] = minus(corner, before);
    const [bx, by] = minus(after, corner);
    const cross = ax * by - ay * bx;
    const turn = Math.abs(Math.atan2(cross, ax * bx + ay * by));
    const reach = radius * Math.tan(turn / 2);
    const start = along(corner, before, reach);
    const end = along(corner, after, reach);

    path += `L${start.map(round)}A${radius} ${radius} 0 0 ${cross > 0 ? 1 : 0} ${end.map(round)}`;
    length += size(minus(start, from)) + radius * turn;
    from = end;
  }

  return {
    path: `${path}L${round(points[last][0])},${round(points[last][1])}`,
    length: length + size(minus(points[last], from)),
  };
}
