// Only bundled in tests. Use the collider set constructed by the real scene.
import { createScene } from "../src/render.mjs";
import { newState, toggleBarrier } from "../src/model.mjs";
import {
  blocked,
  move,
  roomAt,
  stops,
  viewpoints,
  rooms,
  proximity,
} from "../src/plan.mjs";
const s = newState();
const g = createScene(document.createElement("canvas"), () => s);
const doors = g.walls.filter((w) => w.door);
const opened = Object.fromEntries(doors.map((w) => [w.door, true]));
const round = (n) => +n.toFixed(3);
const pitch = 0.25;
// Flood from the forecourt using the same swept move as keyboard control.
function paths(controls) {
  const start = stops.EXT;
  const queue = [[start[0], start[1], 0]];
  const seen = new Set([start[0] + "," + start[1]]);
  for (let at = 0; at < queue.length; at++) {
    const [x, z, cost] = queue[at];
    for (const [dx, dz] of [
      [pitch, 0],
      [0, pitch],
      [-pitch, 0],
      [0, -pitch],
    ]) {
      const u = x + dx,
        v = z + dz,
        k = u + "," + v;
      if (seen.has(k) || u < -26 || u > 36 || v < -25 || v > 30) continue;
      const p = [x, z];
      move(p, dx, dz, g.walls, controls);
      if (Math.hypot(p[0] - u, p[1] - v) > 1e-6) continue;
      seen.add(k);
      queue.push([u, v, cost + pitch]);
    }
  }
  return queue;
}
const route = paths(opened);
const closedEntered = paths({}).filter((p) => roomAt(...p) !== "EXT");
const reached = {};
for (const [id, p] of Object.entries({ ...stops, ...viewpoints })) {
  let closest = Infinity;
  if (!blocked(p[0], p[1], g.walls, opened))
    for (const q of route) {
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) > pitch) continue;
      const a = q.slice(0, 2);
      move(a, p[0] - q[0], p[1] - q[1], g.walls, opened);
      if (Math.hypot(a[0] - p[0], a[1] - p[1]) < 1e-6)
        closest = Math.min(
          closest,
          q[2] + Math.hypot(p[0] - q[0], p[1] - q[1]),
        );
    }
  reached[id] = Number.isFinite(closest) ? round(closest) : null;
}
const passes = {};
for (const wall of doors) {
  const { x, z, door } = wall,
    vertical = wall.w < wall.d;
  const dx = vertical ? 1 : 0,
    dz = vertical ? 0 : 1;
  // Maximum common clearance on the centre line with the rest of the layout intact.
  let depth = 0;
  for (let i = 0; i <= 30; i++) {
    if (
      [1, -1].some((sign) =>
        blocked(
          x + (dx * sign * i) / 10,
          z + (dz * sign * i) / 10,
          g.walls,
          opened,
        ),
      )
    )
      break;
    depth = i / 10;
  }
  const controls = [1, -1].map((sign) => {
    const target = g.targets.find((t) => t.id === door);
    const pos = [x + dx * sign * 0.9, z + dz * sign * 0.9];
    s.world.pose = [...pos, 0, 0];
    if (
      blocked(...pos, g.walls, {}) ||
      proximity(pos, target, g.walls, {}) === null ||
      !toggleBarrier(s, g.walls, door)
    )
      return false;
    g.sync();
    move(
      s.world.pose,
      -dx * sign * 0.9,
      -dz * sign * 0.9,
      g.walls,
      s.world.open,
    );
    if (
      Math.hypot(s.world.pose[0] - x, s.world.pose[1] - z) > 0.001 ||
      toggleBarrier(s, g.walls, door)
    )
      return false;
    move(
      s.world.pose,
      -dx * sign * 0.9,
      -dz * sign * 0.9,
      g.walls,
      s.world.open,
    );
    const crossed =
      Math.hypot(
        s.world.pose[0] - x + dx * sign * 0.9,
        s.world.pose[1] - z + dz * sign * 0.9,
      ) < 0.001;
    const closed = toggleBarrier(s, g.walls, door);
    g.sync();
    return crossed && closed && !s.world.open[door];
  });
  passes[door] = { closed: blocked(x, z, g.walls, {}), depth, controls };
}
const initiallyDisabled = g.targets.filter((t) => t.disabled).map((t) => t.id);
for (const t of g.targets.filter((t) => t.type === "locker"))
  toggleBarrier(s, g.walls, t.id);
g.sync();
const access = {};
for (const t of g.targets) {
  if (t.disabled) continue;
  let nearest = Infinity;
  for (const p of route) {
    if (Math.abs(t.x - p[0]) > 3.42 || Math.abs(t.z - p[1]) > 3.42) continue;
    const d = proximity(p, t, g.walls, opened);
    if (d != null) nearest = Math.min(nearest, d);
  }
  access[t.id] = Number.isFinite(nearest) ? round(nearest) : null;
}
window.pathAudit = {
  initiallyDisabled,
  pitch,
  reachableCells: route.length,
  rooms: rooms.filter((r) => reached[r.id] != null).length,
  closedEntered: closedEntered.length,
  reached,
  passes,
  access,
};
