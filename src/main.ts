import { device } from "@shared/device";
import { loadValues, type SettingsValues } from "@shared/settings";
import { generateXpm2 } from "@busy-app/busy-lib";
import manifest from "./appmeta/manifest.json";
import { LANGS, tr, trn, type Lang } from "./texts";
import { pixAscii, pixClean, pixGrid } from "./pixfont";
import { petGrid, scaleGrid, palette, type Pose } from "./sprites";
import {
  DAY, HOUR, MIN, age, streakNow, checkFaint, dropOldMeals, energy, feed, moodOf, newPet, pat, petFrom, seeIssue, seeRepo, stageOf,
  type Act, type Commit, type Pet,
} from "./pet";
import {
  commitsUrl, countUrl, issueUrl, isUser, readCommits, readCount, readIssue, readRepo, readSearchCommits, readUser, repoUrl, stateOf, targetOf,
  userCommitsUrl, userCountUrl, userIssueUrl, userUrl, MAX_ANSWER, type NetState,
} from "./github";
import { SCENES, SCENE_MS, demoPet } from "./demo";

/*
 * Commit Pet: a pixel pet that lives on a GitHub user's commits or on a repository.
 *
 * - It lives on a repository ("owner/name") or on a user ("name": all their public commits, found by GitHub's search).
 * - Every few minutes the app asks GitHub (public API, no key needed) for the newest commit, the number of commits,
 *   the stars (a repository) or followers (a user), and the open issue left alone the longest.
 * - New commits feed the pet (it eats them on the front), new stars make it dance, an issue forgotten for weeks makes
 *   it sad. No commit for 3 days: it sleeps; 7: it is sick; 14: it faints. The next commit brings it back.
 * - It grows with the commits: egg, baby, kid, teen, adult, legend. It is saved on the bar.
 * - OK pats it, START asks GitHub now, the wheel goes through what it ate today, BACK quits.
 * - The back shows its name, the days in a row with a commit, and little sounds play when it eats, dances or is patted.
 * - No repository set ("demo", the default): a demo pet shows every mood (START: next scene).
 *
 * Memory: the bar's heap is small and GitHub's answers are big (a commit is 5 to 9 KB of JSON). The app asks for one
 * commit at a time (a repository's count of commits comes from the "Link" header), reads at most 4 commits (2 in a
 * search) when several came, refuses an answer over MAX_ANSWER characters, and lets each answer go before the next.
 */

const APP = manifest.id;
const STORE_KEY = "pet_v1";
const MAX_PETS = 3; // a pet per user or repository, the last three
const SETTINGS_MS = 30000;
const TIME_CHECK_MS = 10 * MIN;
const FRAME_MS = 600;
const ACT_MS = 3600;
const REFRESH_MS = 10 * MIN; // 2 to 4 requests each time: about 20 an hour, GitHub allows 60 without a key
const REFRESH_KEY_MS = 3 * MIN; // with a key, 5000 an hour
const ISSUE_EVERY_MS = 30 * MIN;
const COUNT_EVERY_MS = 60 * MIN; // a user's count of commits (a search of its own) changes slowly
const RETRY_MS = [1 * MIN, 2 * MIN, 5 * MIN, 10 * MIN, 30 * MIN];
const LIMIT_WAIT_MS = 15 * MIN;
const MANUAL_GAP_MS = 20000; // START cannot ask GitHub more often than this
const TIMEOUT_MS = 30000;
const PRESS_GAP_MS = 500;
// Commits read at once when several came. A search answer is heavier (each commit carries its repository): 4 of them
// took the heap to 214 KiB of 256 in the emulator, 2 stay well under.
const MAX_LIST = 4;
const MAX_LIST_USER = 2;

const state = {
  lang: "en" as Lang,
  name: "Pixel", // the pet's name
  sounds: true,
  repoSetting: "", // what the settings say ("" or invalid: the demo)
  token: "",
  pet: null as Pet | null,
  demo: true,
  scene: 0,
  sceneAt: 0,
  net: "ok" as NetState | "loading",
  lastFetch: 0,
  issueAt: 0,
  countAt: 0,
  acts: [] as Array<{ act: Act; n: number }>,
  act: "" as Act,
  actUntil: 0,
  actAt: 0, // when the act started
  actN: 0,
  meal: 0, // the meal shown on the back
  frame: 0,
  off: NaN, // the bar's offset from UTC, minutes
};
const t = (key: string) => tr(key, state.lang);

let pets: Record<string, Pet> = {};
let order: string[] = []; // users and repositories, the latest last

// --- Time ---------------------------------------------------------------------------------------------------------------
function offsetOf(stamp: unknown): number | null {
  if (typeof stamp !== "string") return null;
  const m = /(Z|([+-])(\d\d):?(\d\d))$/.exec(stamp.trim());
  if (!m) return null;
  return m[1] === "Z" ? 0 : (m[2] === "-" ? -1 : 1) * (Number(m[3]) * 60 + Number(m[4]));
}
function offMs(): number {
  return (isNaN(state.off) ? -new Date().getTimezoneOffset() : state.off) * MIN;
}
/** The start of the bar's local day, as a UTC time. */
function dayStart(now: number): number {
  const local = now + offMs();
  return local - (((local % DAY) + DAY) % DAY) - offMs();
}

// --- Storage ------------------------------------------------------------------------------------------------------------
function save(): void {
  try {
    const keep: Record<string, Pet> = {};
    for (const r of order) if (pets[r]) keep[r] = pets[r];
    localStorage.setItem(STORE_KEY, JSON.stringify({ order, pets: keep }));
  } catch {
    // the pet would start again at the next launch
  }
}
function restore(): void {
  let raw: string | null = null;
  const now = Date.now();
  try {
    raw = localStorage.getItem(STORE_KEY);
    if (raw === null) return;
    const d = JSON.parse(raw) as { order?: unknown; pets?: unknown };
    const src = d && typeof d.pets === "object" && d.pets ? (d.pets as Record<string, unknown>) : {};
    const list = Array.isArray(d.order) ? (d.order as unknown[]).filter((r): r is string => typeof r === "string") : [];
    for (const r of list.slice(-MAX_PETS)) {
      const p = petFrom(src[r], now);
      if (p && p.repo === r && targetOf(r) === r && !pets[r]) {
        pets[r] = p;
        order.push(r);
      }
    }
    save(); // a damaged save is written back clean at once
  } catch {
    pets = {};
    order = [];
    if (raw !== null) save();
  }
}
/** The pet of a user or repository: the saved one, or a new one (the oldest of four forgotten). */
function petFor(repo: string): Pet {
  let p = pets[repo];
  if (!p) {
    p = pets[repo] = newPet(repo, Date.now());
  }
  order = order.filter((r) => r !== repo);
  order.push(repo);
  while (order.length > MAX_PETS) delete pets[order.shift() as string];
  return p;
}

// --- Settings -----------------------------------------------------------------------------------------------------------
function applySettings(v: SettingsValues | null): void {
  if (!v) return;
  if (typeof v.language === "string" && (LANGS as readonly string[]).includes(v.language)) state.lang = v.language as Lang;
  if (typeof v.name === "string") state.name = pixClean(v.name, 16).trim();
  if (typeof v.sounds === "boolean") state.sounds = v.sounds;
  // the bar refuses an empty text field: "none" (or anything too short to be a key) means no key
  if (typeof v.token === "string") {
    const key = v.token.trim().replace(/[^A-Za-z0-9_]/g, "").slice(0, 255);
    state.token = key.length >= 20 ? key : "";
  }
  const repo = targetOf(v.repo);
  if (repo !== state.repoSetting || (!repo && !state.demo) || (repo && state.demo)) {
    state.repoSetting = repo;
    setRepo();
  }
}
function setRepo(): void {
  const repo = state.repoSetting;
  clearActs();
  state.meal = 0;
  if (!repo) {
    state.demo = true;
    state.pet = demoPet(Date.now());
    state.scene = 0;
    state.sceneAt = Date.now();
    state.net = "ok";
    return;
  }
  state.demo = false;
  state.pet = petFor(repo);
  state.net = "loading";
  state.lastFetch = 0;
  state.issueAt = 0;
  state.countAt = 0;
  fails = 0;
  save();
  schedule(0);
}

// --- Sounds: a short one for each act (the bar plays one sound at a time) ------------------------------------------------
const SOUNDS: Record<string, string> = { eat: "sounds/eat.snd", dance: "sounds/dance.snd", revive: "sounds/revive.snd", pat: "sounds/pat.snd" };
const MAX_IN_FLIGHT = 4;
let inFlight = 0;
let lastPlay = -Infinity;
/** Plays an act's sound, unless sounds are off or four requests are still on their way (each takes memory). */
function playSound(act: Act): void {
  const path = SOUNDS[act];
  if (!path || !state.sounds || stopped || inFlight >= MAX_IN_FLIGHT) return;
  inFlight++;
  let done = false;
  const free = () => {
    if (!done) {
      done = true;
      inFlight = Math.max(0, inFlight - 1);
    }
  };
  setTimeout(free, 3000); // a request that never answers frees its place
  let call: Promise<unknown>;
  try {
    lastPlay = Date.now();
    call = device.AudioPlay({ application_name: APP, path } as never);
  } catch (e) {
    call = Promise.reject(e);
  }
  Promise.resolve(call).then(free, (e: unknown) => {
    free();
    report(e);
  });
}

// --- Acts: eat, dance, pat, revive (one after another) -----------------------------------------------------------------
function clearActs(): void {
  state.acts = [];
  state.act = "";
  state.actUntil = 0;
}
function queueAct(act: Act, n = 0): void {
  if (state.acts.length < 4) state.acts.push({ act, n });
  nextAct(Date.now());
}
function nextAct(now: number): void {
  if (state.act && now < state.actUntil && now >= state.actAt) return;
  const a = state.acts.shift();
  state.act = a ? a.act : "";
  state.actN = a ? a.n : 0;
  state.actUntil = a ? now + ACT_MS : 0;
  state.actAt = now;
  if (a && !state.demo) playSound(a.act);
}

// --- Network ------------------------------------------------------------------------------------------------------------
let fetchTimer: ReturnType<typeof setTimeout> | undefined;
let fetching = false;
let fails = 0;
let stopped = false;
let limitLeft = 60;

type Answer = { status: number; text: string; link: string | null; left: number; reset: number };

async function getRaw(url: string): Promise<Answer> {
  const init: RequestInit = { headers: state.token ? { Accept: "application/vnd.github+json", Authorization: `Bearer ${state.token}` } : { Accept: "application/vnd.github+json" } };
  const res = await fetch(url, init);
  let link: string | null = null, left = NaN, reset = NaN;
  try {
    const h = (res as unknown as { headers?: { get?: (k: string) => string | null } }).headers;
    if (h && typeof h.get === "function") {
      link = h.get("link");
      left = Number(h.get("x-ratelimit-remaining"));
      reset = Number(h.get("x-ratelimit-reset"));
      const size = Number(h.get("content-length"));
      if (Number.isFinite(size) && size > MAX_ANSWER) throw new Error("too big");
    }
  } catch (e) {
    if ((e as Error)?.message === "too big") throw e;
  }
  const text = res.status === 200 ? await res.text() : "";
  return { status: res.status, text, link, left, reset };
}
// GitHub's search wants a little room between two questions (or it answers 403 for a while).
const SEARCH_GAP_MS = 3000;
let searchAt = -Infinity;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
async function get(url: string): Promise<Answer> {
  if (url.indexOf("/search/") > 0) {
    const gap = SEARCH_GAP_MS - (Date.now() - searchAt);
    if (gap > 0 && gap <= SEARCH_GAP_MS) await pause(gap);
    if (stopped) throw new Error("stopped");
    searchAt = Date.now();
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_ok, fail) => {
    timer = setTimeout(() => fail(new Error("timeout")), TIMEOUT_MS);
  });
  try {
    const a = await Promise.race([getRaw(url), late]);
    if (Number.isFinite(a.left)) limitLeft = a.left;
    if (a.status !== 200 && a.status !== 409) {
      const e = new Error(`HTTP ${a.status}`) as Error & { net?: NetState; reset?: number };
      e.net = stateOf(a.status);
      // GitHub's limit for the hour (none left: wait for its reset), or its "secondary" limit for bursts (some left:
      // a minute or two is enough)
      e.reset = a.left > 0 ? (Date.now() + 90000) / 1000 : a.reset;
      throw e;
    }
    return a;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function schedule(ms: number): void {
  if (fetchTimer !== undefined) clearTimeout(fetchTimer);
  fetchTimer = stopped ? undefined : setTimeout(() => void refresh(), Math.max(0, ms));
}

/** Asks GitHub what happened, one small answer at a time. */
async function refresh(): Promise<void> {
  if (fetching || stopped || state.demo || !state.pet) return;
  fetching = true;
  if (fetchTimer !== undefined) clearTimeout(fetchTimer);
  fetchTimer = undefined;
  const p = state.pet;
  const target = p.repo;
  let wait = state.token ? REFRESH_KEY_MS : REFRESH_MS;
  try {
    const now = () => Date.now();
    const user = isUser(target) ? target.slice(1) : "";
    // 1. the newest commit and how many there are: for a repository, the last page of a one-per-page list; for a user,
    //    a search of their commits (newest first, with the count)
    const one = await get(user ? userCommitsUrl(user, 1, now()) : countUrl(target));
    if (state.pet !== p) return; // what the pet lives on changed meanwhile
    if (one.status === 409) {
      // an empty repository: an egg waiting for its first commit
      seeRepo(p, { stars: p.stars, total: 0 });
    } else {
      let newest: Commit[];
      let total: number;
      if (user) {
        newest = readSearchCommits(one.text).commits;
        one.text = "";
        // the count: the user's commits in their own repositories, once an hour (a second search)
        total = p.total;
        if (!state.countAt || now() - state.countAt >= COUNT_EVERY_MS || now() < state.countAt) {
          try {
            const c = readSearchCommits((await get(userCountUrl(user, now()))).text).total;
            if (state.pet !== p) return;
            if (Number.isFinite(c)) total = c;
            state.countAt = now();
          } catch (e) {
            if ((e as { net?: string }).net === "limit") throw e; // the count is a plus: the newest commit is enough
          }
        }
      } else {
        newest = readCommits(one.text);
        const count = readCount(one.link);
        total = Number.isFinite(count) ? count : newest.length;
      }
      one.text = "";
      const before = p.total;
      const changed = newest.length > 0 && newest[0].sha !== p.lastSha;
      let list: Commit[] = newest;
      const first = !p.lastSha;
      // a user's count comes once an hour and only for their own repositories: the list tells what is new
      const more = user ? MAX_LIST_USER : first ? MAX_LIST : Math.min(MAX_LIST, before > 0 ? total - before : 1);
      if (changed && more > 1) {
        // several new ones (or the first look): read the few newest, for their messages
        try {
          const many = await get(user ? userCommitsUrl(user, more, now()) : commitsUrl(target, more));
          if (state.pet !== p) return;
          const got = user ? readSearchCommits(many.text).commits : readCommits(many.text);
          if (got.length && got[0].sha === newest[0].sha) list = got;
        } catch (e) {
          if ((e as { net?: string }).net === "limit") throw e; // the list is a plus: without it, the newest is enough
        }
      }
      const ev = changed ? feed(p, list, now(), dayStart(now()), first || before <= 0 || user ? 0 : total - before, offMs()) : { ate: 0, stars: 0, revived: false };
      seeRepo(p, { stars: p.stars, total });
      if (ev.revived) queueAct("revive");
      if (ev.ate) {
        queueAct("eat", ev.ate);
        state.meal = 0;
      }
    }
    // 2. the stars (a repository) or the followers (a user)
    const fans = user ? readUser((await get(userUrl(user))).text) : readRepo((await get(repoUrl(target))).text).stars;
    if (state.pet !== p) return;
    const gained = seeRepo(p, { stars: fans, total: NaN });
    if (gained) queueAct("dance", gained);
    // 3. the issue left alone the longest (not every time: it changes slowly)
    if (!state.issueAt || now() - state.issueAt >= ISSUE_EVERY_MS || now() < state.issueAt) {
      try {
        const at = readIssue((await get(user ? userIssueUrl(user) : issueUrl(target))).text);
        if (state.pet !== p) return;
        seeIssue(p, at, now());
        state.issueAt = now();
      } catch (e) {
        if ((e as { net?: string }).net === "limit") throw e;
        if ((e as { net?: string }).net === "notfound") state.issueAt = now(); // issues turned off: not asked again soon
      }
    }
    state.net = "ok";
    state.lastFetch = now();
    fails = 0;
    if (limitLeft <= 5) wait = Math.max(wait, 30 * MIN); // few requests left this hour: ask less often
    save();
  } catch (e) {
    const err = e as Error & { net?: NetState; reset?: number };
    const msg = err?.message || String(e);
    if (state.pet === p) {
      state.net = err.net || (/too big|bad|empty/.test(msg) ? "error" : "offline");
      fails++;
      wait = RETRY_MS[Math.min(fails, RETRY_MS.length) - 1];
      if (state.net === "limit") {
        const until = Number.isFinite(err.reset) && (err.reset as number) > 0 ? (err.reset as number) * 1000 - Date.now() + 5000 : LIMIT_WAIT_MS;
        wait = until > 0 && until < 2 * HOUR ? until : LIMIT_WAIT_MS;
      }
      if (state.net === "notfound") wait = Math.max(wait, 10 * MIN);
    }
    console.error(`Commit Pet: GitHub did not answer (${msg})`);
  } finally {
    fetching = false;
    if (!stopped && state.pet === p) schedule(wait);
    else if (!stopped && !state.demo && state.pet) schedule(0); // what it lives on changed during this: ask for the new one
    redraw();
  }
}

// --- Drawing ------------------------------------------------------------------------------------------------------------
type El = Record<string, unknown> & { id: string };
const WHITE = "#FFFFFFFF";
const DIM = "#9A9A9AFF";
const FAINT = "#4A4A4AFF";
const RED = "#FF453AFF";
const GOLD = "#FFD60AFF";
const GREEN = "#39D353FF";
const BLUE = "#58A6FFFF";
const B = "back";

/** About how many pixels a text takes in the bar's fonts: errs on the wide side. */
function pxWidth(s: string, font: string): number {
  if (font === "tiny") return s.length * 4;
  const k = font === "small" ? 1 : font === "large" ? 1.55 : font === "bold" ? 1.5 : 1.4;
  let w = 0;
  for (const ch of s) {
    if (ch === "M" || ch === "W" || ch === "m" || ch === "w") w += 6.5;
    else if ("iljI.,:;!'|".includes(ch)) w += 2.5;
    else if (ch === " ") w += 3;
    else if (ch >= "A" && ch <= "Z") w += 5.5;
    else if (ch >= "0" && ch <= "9") w += 5;
    else w += 4.5;
  }
  return Math.ceil(w * k);
}
function text(id: string, s: string, font: string, color: string, x: number, y: number, align = "top_left", room = 0, display = "front"): El {
  const e: El = { id, type: "text", text: s || " ", font, color, x, y, align, display };
  if (room > 0 && pxWidth(e.text as string, font) > room) {
    e.width = room;
    e.scroll_rate = 600;
    e.scroll_start_delay = 1500;
    e.scroll_repeat_delay = 2000;
    if (align === "top_mid") e.x = x - Math.floor(room / 2);
    if (align === "top_right") e.x = x - room;
    e.align = "top_left";
  }
  return e;
}
const rect = (id: string, x: number, y: number, w: number, h: number, color: string, display = "front"): El => ({
  id, type: "rectangle", x, y, width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)), fill: "solid", fill_colors: [color], border_width: 0, display,
});
const img = (id: string, data: string, x: number, y: number, display = "front"): El => ({ id, type: "xpmbitmap", data, x, y, align: "top_left", display });

// Pictures already made (the heap is small: a few at a time, the oldest dropped first).
const PICS_MAX = 10;
const pics: Record<string, string> = {};
const picOrder: string[] = [];
function keepPic(key: string, make: () => string): string {
  let p = pics[key];
  if (p === undefined) {
    while (picOrder.length >= PICS_MAX) delete pics[picOrder.shift() as string];
    p = pics[key] = make();
    picOrder.push(key);
  }
  return p;
}
function petPic(pose: Pose, back: boolean): string {
  return keepPic(`${pose.stage}:${pose.mood}:${pose.act}:${pose.frame & 3}:${back ? 1 : 0}`, () => {
    const grid = scaleGrid(petGrid(pose), back ? 2 : 1);
    const pal = palette(pose.stage, pose.mood, pose.act, back);
    // only the colours the picture uses
    const used: Record<string, string> = {};
    for (const row of grid) for (const c of row) if (!used[c]) used[c] = pal[c] || "none";
    return generateXpm2({ palette: used, grid });
  });
}

// The pet's name, drawn once in the pixel font (the bar's fonts have no accents).
let nameCache: { key: string; data: string; w: number } | null = null;
function nameEl(name: string, room: number): { data: string; w: number } | null {
  const key = `${name}:${room}`;
  if (!nameCache || nameCache.key !== key) {
    const grid = name ? pixGrid(name, 1, room) : [];
    nameCache = { key, data: grid.length ? generateXpm2({ palette: { "#": "#FFFFFF", ".": "none" }, grid }) : "", w: grid.length ? grid[0].length : 0 };
  }
  return nameCache.w ? nameCache : null;
}

function pose(now: number): Pose {
  const p = state.pet as Pet;
  return { stage: stageOf(p), mood: moodOf(p, now), act: state.act, frame: state.frame };
}
/** 1234 -> "1234", 12345 -> "12.3k", 173419 -> "173k". */
function short(n: number): string {
  if (n < 10000) return String(n);
  if (n < 100000) return `${Math.floor(n / 1000)}.${Math.floor((n % 1000) / 100)}k`;
  if (n < 1e6) return `${Math.floor(n / 1000)}k`;
  return `${Math.floor(n / 1e6)}.${Math.floor((n % 1e6) / 1e5)}M`;
}
function ago(ms: number): string {
  const m = Math.max(0, Math.floor(ms / MIN));
  if (m < 60) return trn("ago_m", state.lang, m);
  if (m < 48 * 60) return trn("ago_h", state.lang, Math.floor(m / 60));
  return trn("ago_d", state.lang, Math.floor(m / (24 * 60)));
}
const MOOD_COLOR: Record<string, string> = { happy: GREEN, ok: WHITE, hungry: "#FF9F0AFF", sad: BLUE, asleep: "#8AB4F8FF", sick: "#B5B35CFF", fainted: DIM, egg: WHITE, eat: "#FF9F0AFF", dance: GOLD, pat: "#FF6482FF", revive: GOLD };

/** The word for the pet's state, and the line under it on the front. */
function frontWords(ps: Pose): [string, string, string] {
  const key = ps.act || (ps.stage === "egg" ? "egg" : ps.mood);
  let sub = "";
  if (ps.act === "eat") sub = `+${state.actN} ${t("commits")}`;
  else if (ps.act === "dance") {
    const user = !state.demo && state.pet !== null && isUser(state.pet.repo);
    sub = `+${state.actN} ${t(user ? (state.actN > 1 ? "followers" : "follower") : state.actN > 1 ? "stars" : "star")}`;
  }
  return [t(key), MOOD_COLOR[key] || WHITE, sub];
}
function gaugesOf(now: number): [number, number, number] {
  const p = state.pet as Pet;
  return [p.food, p.joy, energy(p, now)];
}
const GAUGE_COLOR = ["#FF9F0AFF", "#FF6482FF", BLUE];

function netWord(): string {
  if (state.demo) return "";
  if (state.net === "loading") return t("loading");
  if (state.net === "offline" || state.net === "error") return t("offline");
  if (state.net === "limit") return t("limit");
  if (state.net === "notfound") return t("notfound");
  return "";
}

function frontEls(now: number): El[] {
  const els: El[] = [];
  const ps = pose(now);
  els.push(img("f_pet", petPic(ps, false), 0, 0));
  const [word, color, sub] = frontWords(ps);
  els.push(text("f_w", word, "small", color, 19, 0, "top_left", 53));
  const net = netWord();
  if (sub) els.push(text("f_s", sub, "tiny", DIM, 19, 10, "top_left", 53));
  else if (net) els.push(text("f_s", net, "tiny", state.net === "loading" ? DIM : RED, 19, 10, "top_left", 53));
  else {
    // three small gauges: food, joy, energy (no words: they fit every language)
    const g = gaugesOf(now);
    for (let i = 0; i < 3; i++) {
      const x = 19 + i * 18;
      els.push(rect(`f_g${i}`, x, 12, 16, 3, FAINT));
      if (g[i] > 0) els.push(rect(`f_v${i}`, x, 12, Math.max(1, Math.round((g[i] * 16) / 100)), 3, GAUGE_COLOR[i]));
    }
  }
  return els;
}

function backEls(now: number): El[] {
  const els: El[] = [];
  const p = state.pet as Pet;
  const ps = pose(now);
  // top: the pet's name (in the pixel font: accents kept), what it lives on; on the right, the demo's mark, the stars
  // (a repository) or the followers (a user)
  const user = isUser(p.repo);
  const fans = p.stars >= 0 ? (user ? `${short(p.stars)} ${t(p.stars === 1 ? "follower" : "followers")}` : `* ${short(p.stars)}`) : "";
  const corner = state.demo ? t("demo").toUpperCase() : fans;
  const right = corner ? 146 - corner.length * 4 - 4 : 146;
  const nm = nameEl(state.name, 70);
  let x = 2;
  if (nm) {
    els.push(img("b_n", nm.data, 2, 0, B));
    x = 2 + nm.w + 5;
  }
  els.push(text("b_r", pixAscii(p.repo), "tiny", DIM, x, 2, "top_left", Math.max(8, right - x), B));
  if (corner) els.push(text("b_d", corner, "tiny", WHITE, 146, 2, "top_right", 0, B));
  els.push(img("b_pet", petPic(ps, true), 2, 12, B));
  // right of the pet: stage and commits, then the three gauges
  const stage = t(`s_${ps.stage}`);
  els.push(text("b_s", ps.stage === "egg" ? stage : `${stage}  ${short(Math.max(p.total, p.eaten))} ${t("commits")}`, "tiny", WHITE, 40, 10, "top_left", 106, B));
  const g = gaugesOf(now);
  const labels = [t("food"), t("joy"), t("energy")];
  for (let i = 0; i < 3; i++) {
    const y = 20 + i * 9;
    els.push(text(`b_gl${i}`, labels[i], "tiny", DIM, 40, y, "top_left", 40, B));
    els.push(rect(`b_gb${i}`, 82, y + 1, 64, 5, FAINT, B));
    if (g[i] > 0) els.push(rect(`b_gv${i}`, 82, y + 1, Math.max(1, Math.round((g[i] * 64) / 100)), 5, WHITE, B));
  }
  // the newest commit
  const line = p.lastCommitAt ? `${t("last_commit")} ${ago(now - p.lastCommitAt)}` : " ";
  els.push(text("b_l", line, "tiny", DIM, 40, 47, "top_left", 106, B));
  // what it ate today, one at a time (the wheel goes through them)
  const meals = p.meals;
  const k = Math.min(state.meal, Math.max(0, meals.length - 1));
  // days in a row with a commit, on the right
  const days = state.demo ? (now - p.lastCommitAt < DAY ? 5 : 0) : streakNow(p, Math.floor((now + offMs()) / DAY));
  const streak = days > 1 ? trn("streak", state.lang, days) : "";
  if (streak) els.push(text("b_k", streak, "tiny", GOLD, 146, 56, "top_right", 0, B));
  const head = meals.length > 1 ? `${t("ate_today")}  ${k + 1}/${meals.length}` : meals.length ? t("ate_today") : " ";
  els.push(text("b_mh", head, "tiny", DIM, 2, 56, "top_left", streak ? 140 - streak.length * 4 : 144, B));
  els.push(text("b_m", meals.length ? pixAscii(meals[k].m) : t("nothing"), "tiny", meals.length ? WHITE : FAINT, 2, 64, "top_left", 144, B));
  // the bottom line: what is wrong, or a sad issue, or the keys
  let foot = t("hint"), footColor = FAINT;
  if (state.demo) foot = t("demo_long");
  else if (state.net === "limit") [foot, footColor] = [t("limit_long"), RED];
  else if (state.net === "notfound") [foot, footColor] = [t("notfound_long"), RED];
  else if (state.net === "offline" || state.net === "error") [foot, footColor] = [t("offline_long"), RED];
  else if (p.forgotten > 14) [foot, footColor] = [trn("forgotten", state.lang, p.forgotten), BLUE];
  els.push(text("b_f", foot, "tiny", footColor, 2, 72, "top_left", 144, B));
  return els;
}

// --- Display loop: only what changed, one request at a time -------------------------------------------------------------
const shown: Record<string, El> = {};
function same(a: El, b: El): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}
let drawing = false;
let again = false;
let ready = false;

function report(e: unknown): void {
  console.error(String((e as { message?: string })?.message ?? e));
}
async function flush(): Promise<void> {
  if (drawing) {
    again = true;
    return;
  }
  drawing = true;
  try {
    do {
      again = false;
      if (!state.pet) break;
      const now = Date.now();
      const els = [...frontEls(now), ...backEls(now)];
      const ids: Record<string, true> = {};
      const changed: El[] = [];
      for (const e of els) {
        ids[e.id] = true;
        const was = shown[e.id];
        if (!was || !same(was, e)) changed.push(e);
      }
      const gone = Object.keys(shown).filter((id) => !ids[id]);
      for (const e of changed) if (shown[e.id] && shown[e.id].type !== e.type) gone.push(e.id);
      if (gone.length) {
        await device.DisplayClear({ application_name: APP, element_ids: gone } as never);
        for (const id of gone) delete shown[id];
      }
      if (stopped) return;
      if (changed.length) {
        await device.DisplayDraw({ application_name: APP, priority: 50, elements: changed as never });
        for (const e of changed) shown[e.id] = e;
      }
    } while (again && !stopped);
  } catch (e) {
    report(e);
    for (const k in shown) delete shown[k];
  } finally {
    drawing = false;
  }
}
const redraw = () => {
  if (!stopped && ready) void flush();
};

// --- Time going by ------------------------------------------------------------------------------------------------------
let lastSave = 0;
function tick(): void {
  if (stopped || !state.pet) return;
  const now = Date.now();
  state.frame = (state.frame + 1) & 1023;
  const p = state.pet;
  if (state.demo) {
    // the demo's scenes follow each other
    if (now - state.sceneAt >= SCENE_MS || now < state.sceneAt) showScene(state.scene + 1);
  } else {
    age(p, now);
    if (checkFaint(p, now)) save();
    dropOldMeals(p, dayStart(now));
    if (state.meal >= p.meals.length) state.meal = 0;
    if (now - lastSave >= 5 * MIN || now < lastSave) {
      lastSave = now;
      save();
    }
  }
  if (state.act && (now >= state.actUntil || now < state.actAt)) nextAct(now); // over (or the clock went back)
  redraw();
}
function showScene(k: number, manual = false): void {
  const now = Date.now();
  const p = state.pet as Pet;
  state.scene = ((k % SCENES.length) + SCENES.length) % SCENES.length;
  state.sceneAt = now;
  const s = SCENES[state.scene];
  s.set(p, now);
  p.total = s.total;
  state.meal = 0;
  clearActs();
  if (s.act) {
    state.act = s.act;
    state.actN = s.act === "eat" ? 2 : 1;
    state.actUntil = now + SCENE_MS;
    state.actAt = now;
    if (manual) playSound(s.act); // the demo plays its sounds only when asked (START), not on its own
  }
}

async function checkTime(): Promise<void> {
  try {
    const a = (await device.TimeGet()) as { timestamp?: unknown };
    const off = offsetOf(a && a.timestamp);
    if (off !== null && Math.abs(off) <= 14 * 60) state.off = off;
  } catch (e) {
    report(e);
  }
}
async function readSettings(): Promise<void> {
  try {
    applySettings((await loadValues()) as SettingsValues | null);
  } catch (e) {
    report(e);
  }
}

// --- Keys ---------------------------------------------------------------------------------------------------------------
let wheelAt = -Infinity;
let wheelDir = 0;
let wheelPaired = false;
const pressAt: Record<string, number> = {};
/** False when the key was pressed less than PRESS_GAP_MS ago (a clock that went back lets it through). */
function pressOk(key: string, now: number): boolean {
  const was = pressAt[key];
  if (was !== undefined && now >= was && now - was < PRESS_GAP_MS) return false;
  pressAt[key] = now;
  return true;
}

function main(): void {
  restore();
  state.pet = demoPet(Date.now());
  const intervals: Array<ReturnType<typeof setInterval>> = [];
  let unbind: (() => void) | undefined;
  const quit = () => {
    stopped = true;
    if (fetchTimer !== undefined) clearTimeout(fetchTimer);
    fetchTimer = undefined;
    while (intervals.length) clearInterval(intervals.pop() as ReturnType<typeof setInterval>);
    if (unbind) unbind();
    unbind = undefined;
    if (!state.demo) save();
    try {
      // stop a sound still playing (the bar logs a warning for stopping when nothing plays)
      if (Math.abs(Date.now() - lastPlay) < 1500) device.AudioStop().catch(() => undefined);
      device.DisplayClear({ application_name: APP }).catch(report);
    } catch (e) {
      report(e);
    }
  };
  const onInput = (event: unknown) => {
    if (!ready || stopped || !state.pet) return;
    const ev = (event && typeof event === "object" ? event : {}) as { key?: unknown; action?: unknown; delta?: unknown };
    const key = typeof ev.key === "string" ? ev.key : "";
    if (key !== "encoder" && ev.action !== "short") return;
    const d = typeof ev.delta === "number" && Number.isFinite(ev.delta) && ev.delta !== 0 ? ev.delta : ev.action === "counterclockwise" ? -1 : 1;
    let step = key === "encoder" ? (d > 0 ? 1 : -1) : 0;
    // A mouse wheel on the emulator often turns the knob twice per notch (50 to 270 ms apart): the second step of such
    // a pair is dropped. Slow turns (over 320 ms apart) count every step.
    if (step) {
      const now = Date.now(), gap = now - wheelAt;
      if (step === wheelDir && gap >= 0 && gap <= 320 && !wheelPaired) {
        wheelPaired = true;
        wheelAt = now;
        step = 0;
      } else {
        wheelPaired = false;
        wheelAt = now;
        wheelDir = step;
      }
      if (!step) return;
    }
    const now = Date.now();
    const p = state.pet;
    if (key === "back") {
      if (state.meal !== 0) state.meal = 0;
      else return quit();
    } else if (key === "ok") {
      if (!pressOk("ok", now)) return;
      if (stageOf(p) === "egg" && !state.demo) return;
      // it always enjoys a pat (a heart); its joy only grows 3 times an hour: the repository decides, not the button
      if (p.fainted && !state.demo) return;
      if (!state.demo && pat(p, now)) save();
      clearActs();
      queueAct("pat");
      if (state.demo) playSound("pat");
    } else if (key === "start") {
      if (!pressOk("start", now)) return;
      if (state.demo) showScene(state.scene + 1, true);
      else if (!fetching && (now - state.lastFetch >= MANUAL_GAP_MS || now < state.lastFetch) && state.net !== "limit") {
        state.net = state.net === "ok" ? "ok" : "loading";
        schedule(0);
      }
    } else if (step) {
      const n = p.meals.length;
      if (n > 1) state.meal = Math.max(0, Math.min(n - 1, state.meal + step));
    }
    redraw();
  };
  unbind = listen("input", onInput);
  intervals.push(setInterval(() => void checkTime(), TIME_CHECK_MS));
  intervals.push(setInterval(() => void readSettings().then(redraw), SETTINGS_MS));
  Promise.all([readSettings(), checkTime()])
    .then(() => {
      if (stopped) return;
      if (!state.repoSetting && state.demo) setRepo(); // no repository: the demo (fresh)
      intervals.push(setInterval(tick, FRAME_MS));
      ready = true;
      redraw();
    })
    .catch(report);
}

main();
