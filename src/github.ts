// Reading GitHub's public API: the addresses asked for, and the few numbers kept from each answer. Pure functions:
// the answers are read here and let go at once (the bar's memory is small).

import type { Commit, Repo } from "./pet";

export const API = "https://api.github.com/repos/";
export const MAX_ANSWER = 60000; // characters: a bigger answer is let go (4 commits are about 30000)

/** "owner/name" from what a person typed: "owner/name", "github.com/owner/name", a full link, with or without ".git". */
export function repoOf(input: unknown): string {
  if (typeof input !== "string") return "";
  let s = input.trim();
  s = s.replace(/^https?:\/\//i, "").replace(/^(www\.)?github\.com\//i, "");
  s = s.replace(/[?#].*$/, "").replace(/\.git$/i, "").replace(/\/+$/, "");
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})(?:\/.*)?$/.exec(s);
  if (!m || m[2] === "." || m[2] === "..") return "";
  return `${m[1]}/${m[2]}`;
}

/** A GitHub user name from what a person typed: "name", "@name", "github.com/name". "" if it is not one. */
export function userOf(input: unknown): string {
  if (typeof input !== "string") return "";
  let s = input.trim();
  s = s.replace(/^https?:\/\//i, "").replace(/^(www\.)?github\.com\//i, "").replace(/^@/, "");
  s = s.replace(/[?#].*$/, "").replace(/\/+$/, "");
  return /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(s) ? s : "";
}

/**
 * What the pet lives on: a repository ("owner/name") or every public commit of a user ("@name", kept with its @).
 * "" for the demo (an empty field, "demo", or something that is neither).
 */
export function targetOf(input: unknown): string {
  if (typeof input === "string" && /^\s*demo\s*$/i.test(input)) return "";
  const repo = repoOf(input);
  if (repo) return repo;
  const user = userOf(input);
  return user ? `@${user}` : "";
}
export const isUser = (target: string) => target.charAt(0) === "@";

export const repoUrl = (repo: string) => `${API}${repo}`;
export const commitsUrl = (repo: string, n: number) => `${API}${repo}/commits?per_page=${Math.max(1, Math.min(4, Math.floor(n) || 1))}`;
export const countUrl = (repo: string) => `${API}${repo}/commits?per_page=1`;
// A user: the search finds their commits in every public repository (default branches), newest first. Commits dated
// in the future (a wrong clock somewhere) would stay first for ever: the search stops at tomorrow.
const ROOT = "https://api.github.com/";
/** "2026-12-08": the day after `now`, UTC. */
export function dayAfter(now: number): string {
  return new Date(now + 86400000).toISOString().slice(0, 10);
}
export const userCommitsUrl = (user: string, n: number, now: number) =>
  `${ROOT}search/commits?q=${encodeURIComponent(`author:${user} committer-date:<=${dayAfter(now)}`)}&sort=committer-date&order=desc&per_page=${Math.max(1, Math.min(4, Math.floor(n) || 1))}`;
/**
 * The user's commits in their own repositories. Counting every repository would count each fork's copies again
 * (millions for a famous author): the pet grows with what the user wrote in their projects.
 */
export const userCountUrl = (user: string, now: number) =>
  `${ROOT}search/commits?q=${encodeURIComponent(`author:${user} user:${user} committer-date:<=${dayAfter(now)}`)}&per_page=1`;
export const userUrl = (user: string) => `${ROOT}users/${user}`;
/** The open issue left alone the longest in the user's repositories. */
export const userIssueUrl = (user: string) => `${ROOT}search/issues?q=user:${user}+is:issue+is:open&sort=updated&order=asc&per_page=1`;

/** The open issue (or pull request) left alone the longest. */
export const issueUrl = (repo: string) => `${API}${repo}/issues?state=open&sort=updated&direction=asc&per_page=1`;

function parse(text: unknown): unknown {
  if (typeof text !== "string" || !text.length) throw new Error("empty");
  if (text.length > MAX_ANSWER) throw new Error("too big");
  return JSON.parse(text) as unknown;
}
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
function time(v: unknown): number {
  if (typeof v !== "string") return NaN;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : NaN;
}

export function readRepo(text: string): Repo {
  const d = parse(text) as Record<string, unknown> | null;
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new Error("bad");
  const stars = num(d.stargazers_count);
  if (!Number.isFinite(stars)) throw new Error("bad");
  return { stars, total: NaN };
}

export function readCommits(text: string): Commit[] {
  const d = parse(text);
  if (!Array.isArray(d)) throw new Error("bad");
  return commitsOf(d, false);
}
/** A search of commits: the commits (newest first, each message starting with its repository) and the total count. */
export function readSearchCommits(text: string): { commits: Commit[]; total: number } {
  const d = parse(text) as { total_count?: unknown; items?: unknown } | null;
  if (!d || typeof d !== "object" || !Array.isArray(d.items)) throw new Error("bad");
  const total = num(d.total_count);
  return { commits: commitsOf(d.items, true), total: Number.isFinite(total) ? total : NaN };
}
function commitsOf(d: unknown[], withRepo: boolean): Commit[] {
  const out: Commit[] = [];
  for (const x of d) {
    if (out.length >= 10) break;
    const c = x as { sha?: unknown; commit?: { message?: unknown; committer?: { date?: unknown }; author?: { date?: unknown } } } | null;
    if (!c || typeof c.sha !== "string" || !c.commit || typeof c.commit !== "object") continue;
    const t = Number.isFinite(time(c.commit.committer?.date)) ? time(c.commit.committer?.date) : time(c.commit.author?.date);
    if (!Number.isFinite(t)) continue;
    let msg = typeof c.commit.message === "string" ? c.commit.message.slice(0, 300) : "";
    const repo = (x as { repository?: { name?: unknown } }).repository;
    if (withRepo && repo && typeof repo.name === "string") msg = `${repo.name.slice(0, 40)}: ${msg}`;
    out.push({ sha: c.sha.slice(0, 40), msg, t });
  }
  return out;
}

/** A user's followers. */
export function readUser(text: string): number {
  const d = parse(text) as { followers?: unknown } | null;
  const n = d && typeof d === "object" ? num(d.followers) : NaN;
  if (!Number.isFinite(n)) throw new Error("bad");
  return n;
}

/** When the most forgotten open issue was last updated, or null when there is none (a list, or a search's items). */
export function readIssue(text: string): number | null {
  let d = parse(text);
  if (d && typeof d === "object" && !Array.isArray(d) && Array.isArray((d as { items?: unknown }).items)) d = (d as { items: unknown[] }).items;
  if (!Array.isArray(d)) throw new Error("bad");
  if (!d.length) return null;
  const t = time((d[0] as { updated_at?: unknown } | null)?.updated_at);
  return Number.isFinite(t) ? t : null;
}

/** The number of commits from a "Link" header of a per_page=1 list: the last page's number. NaN when not there. */
export function readCount(link: unknown): number {
  if (typeof link !== "string") return NaN;
  const m = /[?&]page=(\d+)>;\s*rel="last"/.exec(link);
  return m ? Number(m[1]) : NaN;
}

/** Why an answer failed, from its status: the pet shows a different face for each. */
export type NetState = "ok" | "offline" | "limit" | "notfound" | "error";
export function stateOf(status: number): NetState {
  if (status === 404 || status === 451 || status === 422) return "notfound"; // 422: a search for a user that does not exist
  if (status === 403 || status === 429) return "limit";
  if (status === 401) return "notfound"; // a wrong key: the repository cannot be seen
  return "error";
}
