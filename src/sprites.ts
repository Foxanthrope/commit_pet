// The pet's pictures, drawn by code: a round little creature whose size grows with its stage, a face for each mood,
// and a few props (a commit to eat, notes to dance to, a heart, Zz, stars). Grids of characters, one per pixel:
// "." empty, "o" outline, "b" body, "h" belly, "e" eye, "c" cheek, "y" prop, "r" second prop, "w" white.

import type { Act, Mood, Stage } from "./pet";

export const SIZE = 16;

type Grid = string[][];

const blank = (): Grid => {
  const g: Grid = [];
  for (let y = 0; y < SIZE; y++) {
    const row: string[] = [];
    for (let x = 0; x < SIZE; x++) row.push(".");
    g.push(row);
  }
  return g;
};
const put = (g: Grid, x: number, y: number, c: string) => {
  if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) g[y][x] = c;
};
/** Small pictures for the props, "#" a pixel of the given colour. */
function stamp(g: Grid, x: number, y: number, rows: string[], c: string): void {
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) if (row[dx] === "#") put(g, x + dx, y + dy, c);
  });
}

// Body size by stage: width and height (in pixels), whole numbers.
const BODY: Record<Stage, [number, number]> = { egg: [8, 10], baby: [8, 7], kid: [10, 8], teen: [11, 9], adult: [13, 10], legend: [13, 10] };

/** A filled ellipse (body), its edge as outline. Bottom on row `bottom`, centred on cx2 / 2 (half pixels). */
function blob(g: Grid, cx2: number, bottom: number, w: number, h: number, squash: number): { top: number; left: number; right: number } {
  const hh = Math.max(3, h - squash);
  const ww = w + squash;
  const top = bottom - hh + 1;
  const inside = (x: number, y: number) => {
    // ellipse test in whole numbers: ((2x+1-cx2*... ) scaled)
    const dx = 2 * x + 1 - cx2; // distance to the centre, in half pixels
    const dy = 2 * y + 1 - (2 * top + hh); // same
    return dx * dx * hh * hh + dy * dy * ww * ww <= ww * ww * hh * hh;
  };
  let left = SIZE, right = 0;
  for (let y = top; y <= bottom; y++)
    for (let x = 0; x < SIZE; x++)
      if (inside(x, y)) {
        put(g, x, y, "b");
        if (x < left) left = x;
        if (x > right) right = x;
      }
  // outline: a body pixel with an empty side
  const edge: Array<[number, number]> = [];
  for (let y = top; y <= bottom; y++)
    for (let x = 0; x < SIZE; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) edge.push([x, y]);
    }
  for (const [x, y] of edge) put(g, x, y, "o");
  return { top, left, right };
}

export type Pose = { stage: Stage; mood: Mood; act: Act; frame: number };

export function petGrid(p: Pose): string[] {
  const g = blank();
  const f = p.frame & 1;
  if (p.stage === "egg") {
    // an egg that wobbles, with spots
    const sx = f ? 1 : 0;
    const e = blob(g, 16 + sx * 2, 15, 8, 10, 0);
    stamp(g, 6 + sx, e.top + 3, ["#..", "...", "..#"], "h");
    stamp(g, 9 + sx, e.top + 5, ["#", "", "#"], "h");
    if (f) stamp(g, 12, e.top, ["#", ".", "#"], "y");
    return g.map((r) => r.join(""));
  }
  const [w, h] = BODY[p.stage];
  const mood = p.mood;
  const act = p.act;
  const lying = mood === "fainted" && act !== "revive";
  const asleep = mood === "asleep" && !act;
  // the body bobs on the beat; it dances side to side; it lies flat when fainted
  let cx2 = 16;
  let bottom = 15;
  let squash = 0;
  if (lying) squash = 3;
  else if (asleep) squash = f; // breathing
  else if (act === "dance" || act === "revive") cx2 += f ? 2 : -2;
  else if (mood === "happy" || act === "pat") bottom -= f; // hops
  else if (mood !== "sick") bottom -= f && mood !== "sad" ? 1 : 0;
  if (act === "eat") cx2 -= 2; // room on its right for the food
  const b = blob(g, cx2, bottom, w, h, squash);
  const cx = Math.floor(cx2 / 2);
  const top = b.top;
  const hb = bottom - top + 1;
  // belly
  if (hb >= 8) for (let x = cx - 2; x <= cx + 1; x++) if (g[bottom - 2][x] === "b") put(g, x, bottom - 2, "h");
  // feet
  if (!lying) {
    put(g, cx - 3, bottom, "o");
    put(g, cx + 2, bottom, "o");
  }
  // antenna (kid and older) with a dot; ears for adults; a crown for legends
  if (!lying && (p.stage === "kid" || p.stage === "teen")) {
    put(g, cx, top - 1, "o");
    put(g, cx, top - 2, "y");
  }
  if (!lying && (p.stage === "adult" || p.stage === "legend")) {
    put(g, b.left + 2, top - 1, "o");
    put(g, b.right - 2, top - 1, "o");
  }
  if (p.stage === "legend" && !lying) stamp(g, cx - 3, Math.max(0, top - 3), ["#.#.#.#", "#######"], "y");
  if (p.stage === "teen" && !lying) {
    put(g, b.left + 1, top + 1, "o"); // a tuft
  }
  // face: eyes a third down, mouth under
  const ey = top + Math.max(2, Math.floor(hb / 3)) + (lying ? -1 : 0);
  const gap = w >= 11 ? 3 : 2;
  const exL = cx - gap, exR = cx + gap - 1;
  const eyes = (kind: string) => {
    for (const x of [exL, exR]) {
      if (kind === "dot") {
        put(g, x, ey, "e");
        put(g, x, ey + 1, "e");
      } else if (kind === "happy") {
        put(g, x - 1, ey + 1, "e");
        put(g, x, ey, "e");
        put(g, x + 1, ey + 1, "e");
      } else if (kind === "closed") {
        put(g, x - 1, ey + 1, "e");
        put(g, x, ey + 1, "e");
        put(g, x + 1, ey + 1, "e");
      } else if (kind === "x") {
        put(g, x - 1, ey, "e");
        put(g, x + 1, ey, "e");
        put(g, x, ey + 1, "e");
        put(g, x - 1, ey + 2, "e");
        put(g, x + 1, ey + 2, "e");
      } else if (kind === "sad") {
        put(g, x, ey + 1, "e");
        put(g, x + (x < cx ? 1 : -1), ey, "e");
      } else if (kind === "spin") {
        put(g, x, ey, "e");
        put(g, x + 1, ey + 1, "e");
        put(g, x - 1, ey + 1, "e");
      }
    }
  };
  const my = ey + 3;
  const mouth = (kind: string) => {
    if (kind === "smile") {
      put(g, cx - 2, my - 1, "e");
      put(g, cx - 1, my, "e");
      put(g, cx, my, "e");
      put(g, cx + 1, my - 1, "e");
    } else if (kind === "open") {
      put(g, cx - 1, my - 1, "e");
      put(g, cx, my - 1, "e");
      put(g, cx - 1, my, "r");
      put(g, cx, my, "r");
    } else if (kind === "o") {
      put(g, cx - 1, my - 1, "e");
      put(g, cx, my - 1, "e");
      put(g, cx - 1, my, "e");
      put(g, cx, my, "e");
    } else if (kind === "frown") {
      put(g, cx - 2, my, "e");
      put(g, cx - 1, my - 1, "e");
      put(g, cx, my - 1, "e");
      put(g, cx + 1, my, "e");
    } else if (kind === "flat") {
      put(g, cx - 1, my, "e");
      put(g, cx, my, "e");
    } else if (kind === "wave") {
      put(g, cx - 2, my, "e");
      put(g, cx - 1, my - 1, "e");
      put(g, cx, my, "e");
      put(g, cx + 1, my - 1, "e");
    }
  };
  const cheeks = () => {
    put(g, exL - 1, ey + 2, "c");
    put(g, exR + 1, ey + 2, "c");
  };
  if (act === "eat") {
    eyes("happy");
    mouth(f ? "o" : "open");
    // a commit (a dot on a line) goes in the mouth
    if (!f) stamp(g, b.right + 1, my - 2, [".#.", "###", ".#."], "y");
    else stamp(g, b.right + 1, my - 1, ["#"], "y");
  } else if (act === "dance" || act === "revive") {
    eyes("happy");
    mouth("smile");
    cheeks();
    // notes (dance) or stars (revive) around it
    const prop = act === "dance" ? [".##", ".#.", "##."] : [".#.", "###", ".#."];
    stamp(g, f ? 0 : 13, f ? 1 : 3, prop, "y");
    stamp(g, f ? 13 : 0, f ? 4 : 0, prop, "r");
  } else if (act === "pat") {
    eyes("happy");
    mouth("smile");
    cheeks();
    stamp(g, cx - 2, Math.max(0, top - 5 + f), [".#.#.", "#####", ".###.", "..#.."], "r");
  } else if (mood === "fainted") {
    eyes("x");
    mouth("flat");
    // little stars turning over its head
    stamp(g, f ? cx - 4 : cx + 2, Math.max(0, top - 3), [".#.", "#.#", ".#."], "y");
    stamp(g, f ? cx + 2 : cx - 4, Math.max(0, top - 2), ["#"], "y");
  } else if (mood === "asleep") {
    eyes("closed");
    mouth("flat");
    stamp(g, 12, f ? 0 : 1, ["###", "..#", ".#.", "#..", "###"], "y");
    if (f) stamp(g, 10, 4, ["##", ".#", "##"], "y");
  } else if (mood === "sick") {
    eyes("spin");
    mouth("wave");
    // a drop of sweat
    stamp(g, b.right, top + (f ? 1 : 2), [".#", "##"], "r");
  } else if (mood === "sad") {
    eyes("sad");
    mouth("frown");
    if (f) put(g, exL, ey + 2, "r"); // a tear
    if (f) put(g, exL, ey + 3, "r");
  } else if (mood === "hungry") {
    eyes("dot");
    mouth("o");
    if (f) stamp(g, b.right + 1, top, ["#.#", ".#.", "#.#"], "y"); // a little "?" mark of hunger
  } else if (mood === "happy") {
    eyes(f ? "happy" : "dot");
    mouth("smile");
    cheeks();
  } else {
    eyes(f && p.frame % 4 === 3 ? "closed" : "dot"); // a blink now and then
    mouth("smile");
  }
  return g.map((r) => r.join(""));
}

/** The grid scaled up (each pixel n x n). */
export function scaleGrid(grid: string[], n: number): string[] {
  if (n <= 1) return grid;
  const out: string[] = [];
  for (const row of grid) {
    let line = "";
    for (const c of row) line += c.repeat(n);
    for (let k = 0; k < n; k++) out.push(line);
  }
  return out;
}

// Colours. The front is in colour; the back shows them as greys (so the back's palette is grey on purpose).
export const BODY_COLOR: Record<Stage, string> = { egg: "#F2E8CF", baby: "#9BE9A8", kid: "#40C463", teen: "#30A14E", adult: "#26A641", legend: "#39D353" };
export function palette(stage: Stage, mood: Mood, act: Act, back: boolean): Record<string, string> {
  let body = BODY_COLOR[stage];
  if (!act && mood === "sick") body = "#B5B35C";
  if (!act && mood === "sad") body = "#6CB6C8";
  if (!act && mood === "fainted") body = "#8B949E";
  if (back) body = "#FFFFFF";
  const prop = act === "pat" || act === "revive" ? "#FFD60A" : act === "eat" ? "#FF9F0A" : act === "dance" ? "#FFD60A" : mood === "asleep" ? "#8AB4F8" : "#FFD60A";
  const prop2 = act === "pat" ? "#FF453A" : mood === "sick" || mood === "sad" ? "#64D2FF" : act === "eat" ? "#FF453A" : "#FF6482";
  return {
    ".": "none",
    o: back ? "#9A9A9A" : "#1B4721",
    b: body,
    h: back ? "#D0D0D0" : "#FFF8E7",
    e: back ? "#000000" : "#0D1117",
    c: back ? "#9A9A9A" : "#FF7B9C",
    y: back ? "#FFFFFF" : prop,
    r: back ? "#D0D0D0" : prop2,
    w: "#FFFFFF",
  };
}
