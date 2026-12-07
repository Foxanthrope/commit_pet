// Commit Pet's rules: how the repository's life becomes the pet's mood. Pure logic, no device: tested on its own.
//
// - Commits feed it (food), new stars make it happy (joy), an issue forgotten for weeks makes it sad.
// - No commit for 3 days: it falls asleep; 7 days: it gets sick; 14 days: it faints. It never dies: the next commit
//   wakes it up (a fainted pet comes back with a little "revived" dance).
// - It grows with the repository's commits: egg, baby, kid, teen, adult, legend.
// Every value is a whole number; time is in milliseconds.

export const MIN = 60000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const FOOD_PER_COMMIT = 20;
export const FOOD_LOSS_MS = 15 * MIN; // 1 point of food lost every 15 minutes: full to empty in 25 hours
export const JOY_STEP_MS = 30 * MIN; // joy moves 1 point toward its resting level every 30 minutes
export const JOY_PER_STAR = 15;
export const JOY_PER_PAT = 4;
export const PATS_PER_HOUR = 3; // a pat only counts 3 times an hour: the repository decides, not the button
export const MAX_ELAPSED = 30 * DAY; // a clock that jumps far ahead does not age the pet more than this
export const MAX_MEALS = 20;
export const MEAL_LEN = 72;

export const SLEEP_AFTER = 3 * DAY;
export const SICK_AFTER = 7 * DAY;
export const FAINT_AFTER = 14 * DAY;

export type Stage = "egg" | "baby" | "kid" | "teen" | "adult" | "legend";
export const STAGES: readonly Stage[] = ["egg", "baby", "kid", "teen", "adult", "legend"];
const STAGE_AT = [0, 1, 25, 200, 1000, 10000]; // commits needed for each stage

export type Mood = "happy" | "ok" | "hungry" | "sad" | "asleep" | "sick" | "fainted";
export type Act = "" | "eat" | "dance" | "pat" | "revive";

export type Meal = { m: string; t: number }; // a commit message's first line, and its time

export type Pet = {
  repo: string; // "owner/name" the pet lives on ("" before the first data)
  food: number; // 0..100
  joy: number; // 0..100
  at: number; // food aged up to here
  jat: number; // joy aged up to here
  lastSha: string; // the newest commit already eaten
  lastCommitAt: number; // the newest commit's time (0: none known)
  stars: number; // -1: not known yet
  total: number; // the repository's commits (as far as known)
  eaten: number; // commits eaten since the pet was born
  meals: Meal[]; // newest first
  forgotten: number; // days the most forgotten open issue has waited (0: none)
  fainted: boolean;
  pats: number[]; // times of the recent pats (for the hourly limit)
  streak: number; // days in a row with a commit
  streakDay: number; // the local day (days since 1970) of the newest of them (0: none)
  born: number;
};

export function newPet(repo: string, now: number): Pet {
  return { repo, food: 60, joy: 60, at: now, jat: now, lastSha: "", lastCommitAt: 0, stars: -1, total: 0, eaten: 0, meals: [], forgotten: 0, fainted: false, pats: [], streak: 0, streakDay: 0, born: now };
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const int = (v: unknown, lo: number, hi: number, dflt: number) =>
  typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : dflt;

/** The level joy rests at: lower while an issue waits for weeks (up to -30 points). */
export function joyRest(p: Pet): number {
  const sad = p.forgotten > 14 ? Math.min(30, Math.floor((p.forgotten - 14) / 2)) : 0;
  return 50 - sad;
}

/** Steps of `step` ms between `from` and now: [steps, new from]. A clock gone back restarts from now; a jump is capped. */
function steps(from: number, now: number, step: number): [number, number] {
  if (now < from) return [0, now];
  if (now - from > MAX_ELAPSED) return [Math.floor(MAX_ELAPSED / step), now];
  const n = Math.floor((now - from) / step);
  return [n, from + n * step]; // the part of a step not yet gone is kept: no drift however often it is called
}

/** Ages food and joy up to now. */
export function age(p: Pet, now: number): void {
  if (!Number.isFinite(now)) return;
  const [f, fat] = steps(p.at, now, FOOD_LOSS_MS);
  p.at = fat;
  p.food = clamp(p.food - f, 0, 100);
  const [j, jat] = steps(p.jat, now, JOY_STEP_MS);
  p.jat = jat;
  const rest = joyRest(p);
  if (p.joy > rest) p.joy = Math.max(rest, p.joy - j);
  else if (p.joy < rest) p.joy = Math.min(rest, p.joy + j);
}

/** Energy, from the time since the newest commit: 100 just after, 0 after 3 days. */
export function energy(p: Pet, now: number): number {
  if (!p.lastCommitAt) return 50;
  const since = Math.max(0, now - p.lastCommitAt);
  return clamp(100 - Math.floor((since * 100) / SLEEP_AFTER), 0, 100);
}

export function stageOf(p: Pet): Stage {
  if (!p.repo || (p.total === 0 && p.eaten === 0 && !p.lastCommitAt)) return "egg";
  const n = Math.max(p.total, p.eaten, 1);
  let s = 1;
  for (let i = 1; i < STAGE_AT.length; i++) if (n >= STAGE_AT[i]) s = i;
  return STAGES[s];
}

/** Commits still needed for the next stage (0 at the last one). */
export function toNextStage(p: Pet): number {
  const n = Math.max(p.total, p.eaten);
  for (let i = 1; i < STAGE_AT.length; i++) if (n < STAGE_AT[i]) return STAGE_AT[i] - n;
  return 0;
}

export function moodOf(p: Pet, now: number): Mood {
  if (p.fainted) return "fainted";
  if (p.lastCommitAt) {
    const since = now - p.lastCommitAt;
    if (since >= SICK_AFTER) return "sick";
    if (since >= SLEEP_AFTER) return "asleep";
  }
  if (p.food < 25) return "hungry";
  if (p.joy < 30) return "sad";
  if (p.joy >= 65 && p.food >= 50) return "happy";
  return "ok";
}

/** Faints after 14 days without a commit (checked as time goes by). */
export function checkFaint(p: Pet, now: number): boolean {
  if (!p.fainted && p.lastCommitAt && now - p.lastCommitAt >= FAINT_AFTER) {
    p.fainted = true;
    return true;
  }
  return false;
}

export type Commit = { sha: string; msg: string; t: number };
export type Repo = { stars: number; total: number };
export type Events = { ate: number; stars: number; revived: boolean };

/** First line of a commit message, plain and short. */
export function firstLine(msg: string): string {
  const s = String(msg).split("\n")[0].replace(/\s+/g, " ").trim();
  return s.length > MEAL_LEN ? s.slice(0, MEAL_LEN - 3) + "..." : s;
}

/**
 * The newest commits (newest first) are eaten: the ones after the last eaten. The first time, none is eaten (they
 * are the pet's past), but the newest gives the time of the last commit and the list of today's meals.
 */
/** The days in a row: a commit on the day after the last one adds a day, a gap starts again at 1. */
export function countDay(p: Pet, day: number): void {
  if (!Number.isFinite(day) || day <= 0) return;
  if (!p.streakDay || day > p.streakDay + 1) p.streak = 1;
  else if (day === p.streakDay + 1) p.streak = Math.min(p.streak + 1, 99999);
  else return; // the same day, or older: nothing new
  p.streakDay = day;
}
/** The days in a row still alive now: the last one is today or yesterday. */
export function streakNow(p: Pet, today: number): number {
  return p.streakDay && today - p.streakDay <= 1 && today >= p.streakDay ? p.streak : 0;
}

export function feed(p: Pet, commits: Commit[], now: number, dayStart: number, count = 0, offMs = 0): Events {
  const ev: Events = { ate: 0, stars: 0, revived: false };
  const list = commits.filter((c) => c && typeof c.sha === "string" && c.sha && Number.isFinite(c.t));
  if (!list.length) return ev;
  const first = !p.lastSha;
  let fresh: Commit[] = [];
  if (!first) {
    const k = list.findIndex((c) => c.sha === p.lastSha);
    // not in the list: more new commits than the list holds (or a force push): those listed are new, if newer
    fresh = k >= 0 ? list.slice(0, k) : list.filter((c) => c.t >= p.lastCommitAt && c.sha !== p.lastSha);
  }
  age(p, now);
  // the repository's count may say more came than the list shows (only the newest are listed)
  const n = fresh.length ? Math.max(fresh.length, Math.min(Math.floor(count) || 0, 9999)) : 0;
  if (n) {
    ev.ate = n;
    p.food = clamp(p.food + FOOD_PER_COMMIT * Math.min(n, 5), 0, 100);
    p.joy = clamp(p.joy + 2 * Math.min(n, 5), 0, 100);
    p.eaten += n;
    if (p.fainted) {
      p.fainted = false;
      ev.revived = true;
      p.food = Math.max(p.food, 40);
    }
  }
  // days in a row: the new commits (or, the first time, the listed ones), oldest first
  const counted = first ? list : fresh;
  for (let i = counted.length - 1; i >= 0; i--) if (counted[i].t <= now + HOUR) countDay(p, Math.floor((counted[i].t + offMs) / DAY));
  p.lastSha = list[0].sha;
  const newest = Math.max(...list.map((c) => c.t));
  // a commit dated in the future (a wrong clock somewhere) counts as now
  p.lastCommitAt = Math.max(p.lastCommitAt, Math.min(newest, now));
  if (p.fainted && now - p.lastCommitAt < FAINT_AFTER) p.fainted = false; // dates came in later than thought
  // today's meals: the listed commits of today, newest first, without twins
  const meals: Meal[] = [];
  for (const c of list) {
    if (c.t < dayStart || c.t > now + HOUR) continue;
    if (meals.length >= MAX_MEALS) break;
    meals.push({ m: firstLine(c.msg) || "(no message)", t: c.t });
  }
  // keep the meals of today eaten before (beyond the list's reach)
  for (const m of p.meals) {
    if (meals.length >= MAX_MEALS) break;
    if (m.t >= dayStart && !meals.some((x) => x.t === m.t && x.m === m.m)) meals.push(m);
  }
  meals.sort((a, b) => b.t - a.t);
  p.meals = meals;
  return ev;
}

/** New repository numbers: stars gained make the pet dance (the first time, they are only remembered). */
export function seeRepo(p: Pet, r: Repo): number {
  let gained = 0;
  if (Number.isFinite(r.stars) && r.stars >= 0) {
    if (p.stars >= 0 && r.stars > p.stars) {
      gained = r.stars - p.stars;
      p.joy = clamp(p.joy + JOY_PER_STAR * Math.min(gained, 4), 0, 100);
    } else if (p.stars >= 0 && r.stars < p.stars) {
      p.joy = clamp(p.joy - 3, 0, 100); // a star taken back: a little sad
    }
    p.stars = Math.floor(r.stars);
  }
  if (Number.isFinite(r.total) && r.total >= 0) p.total = Math.floor(r.total);
  return gained;
}

/** Days since an issue was last updated (0 when no open issue). */
export function seeIssue(p: Pet, updatedAt: number | null, now: number): void {
  p.forgotten = updatedAt && Number.isFinite(updatedAt) ? clamp(Math.floor((now - updatedAt) / DAY), 0, 9999) : 0;
}

/** A pat with OK: a little joy, 3 times an hour at most. True when it counted. */
export function pat(p: Pet, now: number): boolean {
  p.pats = p.pats.filter((t) => t <= now && now - t < HOUR);
  if (p.fainted || p.pats.length >= PATS_PER_HOUR) return false;
  p.pats.push(now);
  p.joy = clamp(p.joy + JOY_PER_PAT, 0, 100);
  return true;
}

/** Today's meals without yesterday's (called as days go by). */
export function dropOldMeals(p: Pet, dayStart: number): void {
  if (p.meals.some((m) => m.t < dayStart)) p.meals = p.meals.filter((m) => m.t >= dayStart);
}

// --- Saving -------------------------------------------------------------------------------------------------------------
/** The pet read back from a save: anything damaged is replaced by a sane value, null if nothing usable. */
export function petFrom(raw: unknown, now: number): Pet | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.repo !== "string") return null;
  const p = newPet(d.repo.slice(0, 100), now);
  p.food = int(d.food, 0, 100, 60);
  p.joy = int(d.joy, 0, 100, 60);
  p.at = int(d.at, 0, 8.64e15, now);
  p.jat = int(d.jat, 0, 8.64e15, now);
  if (p.at > now + DAY) p.at = now; // saved "in the future": the clock was wrong then
  if (p.jat > now + DAY) p.jat = now;
  p.lastSha = typeof d.lastSha === "string" ? d.lastSha.slice(0, 64) : "";
  p.lastCommitAt = int(d.lastCommitAt, 0, 8.64e15, 0);
  p.stars = int(d.stars, -1, 1e9, -1);
  p.total = int(d.total, 0, 1e9, 0);
  p.eaten = int(d.eaten, 0, 1e9, 0);
  p.forgotten = int(d.forgotten, 0, 9999, 0);
  p.fainted = d.fainted === true;
  p.born = int(d.born, 0, 8.64e15, now);
  p.streak = int(d.streak, 0, 99999, 0);
  p.streakDay = int(d.streakDay, 0, 1e7, 0);
  if (!p.streakDay) p.streak = 0;
  if (Array.isArray(d.meals)) {
    for (const m of d.meals as unknown[]) {
      if (p.meals.length >= MAX_MEALS) break;
      const x = m as Record<string, unknown> | null;
      if (x && typeof x.m === "string" && typeof x.t === "number" && Number.isFinite(x.t)) p.meals.push({ m: x.m.slice(0, MEAL_LEN), t: x.t });
    }
  }
  if (Array.isArray(d.pats)) p.pats = (d.pats as unknown[]).filter((t): t is number => typeof t === "number" && Number.isFinite(t)).slice(-PATS_PER_HOUR);
  return p;
}
