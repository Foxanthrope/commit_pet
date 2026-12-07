// The demo pet: a made-up repository whose life is a short show of every mood, for a first look (no repository set
// yet) and for pictures. START moves to the next scene; the scenes also follow each other on their own.

import { DAY, HOUR, MIN, newPet, type Act, type Pet } from "./pet";

export const DEMO_REPO = "foxanthrope/commit-pet";
export const SCENE_MS = 8000;

const MSGS = [
  "Give the pet a tiny party hat",
  "Fix the wheel skipping two items",
  "Translate the moods to Italian",
  "Feed the pet before midnight",
  "Tidy up the back screen",
];

export type Scene = { name: string; total: number; act: Act; set: (p: Pet, now: number) => void };

const base = (p: Pet, now: number) => {
  p.food = 80;
  p.joy = 80;
  p.at = p.jat = now;
  p.lastCommitAt = now - 25 * MIN;
  p.fainted = false;
  p.forgotten = 3;
  p.stars = 87;
  p.total = 1234;
};
const meals = (p: Pet, now: number, n: number) => {
  p.meals = MSGS.slice(0, n).map((m, i) => ({ m, t: now - (25 + i * 47) * MIN }));
};

export const SCENES: Scene[] = [
  { name: "happy", total: 1234, act: "", set: (p, now) => { base(p, now); meals(p, now, 3); } },
  { name: "eat", total: 1235, act: "eat", set: (p, now) => { base(p, now); p.lastCommitAt = now; meals(p, now, 4); p.meals[0].t = now; } },
  { name: "dance", total: 12345, act: "dance", set: (p, now) => { base(p, now); p.stars = 88; meals(p, now, 4); } },
  { name: "pat", total: 8, act: "pat", set: (p, now) => { base(p, now); p.joy = 90; meals(p, now, 4); } },
  { name: "hungry", total: 64, act: "", set: (p, now) => { base(p, now); p.food = 12; p.joy = 50; p.lastCommitAt = now - 30 * HOUR; meals(p, now, 0); } },
  { name: "sad", total: 320, act: "", set: (p, now) => { base(p, now); p.food = 55; p.joy = 18; p.forgotten = 41; meals(p, now, 1); } },
  { name: "asleep", total: 1236, act: "", set: (p, now) => { base(p, now); p.food = 20; p.joy = 40; p.lastCommitAt = now - 4 * DAY; meals(p, now, 0); } },
  { name: "sick", total: 180, act: "", set: (p, now) => { base(p, now); p.food = 0; p.joy = 25; p.lastCommitAt = now - 9 * DAY; meals(p, now, 0); } },
  { name: "fainted", total: 1236, act: "", set: (p, now) => { base(p, now); p.food = 0; p.joy = 20; p.lastCommitAt = now - 15 * DAY; p.fainted = true; meals(p, now, 0); } },
  { name: "revive", total: 1237, act: "revive", set: (p, now) => { base(p, now); p.food = 40; p.lastCommitAt = now; meals(p, now, 1); p.meals[0].t = now; } },
];

export function demoPet(now: number): Pet {
  const p = newPet(DEMO_REPO, now);
  p.lastSha = "demo";
  SCENES[0].set(p, now);
  return p;
}
