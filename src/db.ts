import Dexie, { type EntityTable } from "dexie";

// ── Domain ────────────────────────────────────────────────────────────────

export type Status =
  | "new"
  | "started"
  | "image_sent"
  | "image_received"
  | "data_sent"
  | "data_received"
  | "matcher_sent"
  | "matcher_received"
  | "matched"
  | "handshake_done"
  | "we_rejected"
  | "they_rejected"
  | "timeout";

export const ALL_STATUSES: Status[] = [
  "new",
  "started",
  "image_sent",
  "image_received",
  "data_sent",
  "data_received",
  "matcher_sent",
  "matcher_received",
  "matched",
  "handshake_done",
  "we_rejected",
  "they_rejected",
  "timeout",
];

export interface StatusChange {
  status: Status;
  at: number;
}

/** Fields the user fills in on the create / edit form. Optional ones hold "" when unset. */
export interface TaskInput {
  number: string;
  name: string;
  job: string;
  location: string;
  /** ISO `yyyy-mm-dd`, or "" when unset. */
  date: string;
  misc: string;
  status: Status;
}

/** A stored task row. Everything outside of `TaskInput` is derived or audit data. */
export interface Task extends TaskInput {
  id: string;
  /** Lowercased `number`; unique index that makes numbers case-insensitively unique. */
  numberKey: string;
  /** Word/prefix tokens of number, name, job, location and notes — powers instant search. */
  searchTokens: string[];
  createdAt: number;
  updatedAt: number;
  statusChangedAt: number;
  history: StatusChange[];
}

export type StatusFilter = Status | "all";

// ── Database ──────────────────────────────────────────────────────────────

const db = new Dexie("TaskTrackerDB") as Dexie & {
  tasks: EntityTable<Task, "id">;
};

db.version(1).stores({
  tasks: "id, &numberKey, status, date, createdAt, updatedAt, statusChangedAt, *searchTokens",
});

// Same indexes as v1 — this version only backfills `location` on rows written
// before the field existed, and re-tokenizes them so location becomes searchable.
db.version(2)
  .stores({})
  .upgrade((tx) =>
    tx.table<Task>("tasks").toCollection().modify((task) => {
      task.location = (task.location as string | undefined) ?? "";
      task.searchTokens = tokenize(task.number, task.name, task.job, task.location, task.misc);
    }),
  );

export { db };

// ── Search index ──────────────────────────────────────────────────────────

/**
 * Splits values into lowercase tokens: the whole value plus each alphanumeric
 * run, so "TK-001" is findable by "tk", "001" and "tk-001".
 */
function tokenize(...values: string[]): string[] {
  const tokens = new Set<string>();
  for (const value of values) {
    const normalized = value.trim().toLowerCase();
    if (!normalized) continue;
    if (normalized.length <= 60) tokens.add(normalized);
    for (const part of normalized.split(/[^a-z0-9]+/)) {
      if (part) tokens.add(part);
    }
  }
  return [...tokens];
}

function haystack(task: Task): string {
  return `${task.number} ${task.name} ${task.job} ${task.location} ${task.misc}`.toLowerCase();
}

function normalizeNumber(number: string): string {
  return number.trim();
}

export function numberKeyOf(number: string): string {
  return normalizeNumber(number).toLowerCase();
}

// ── Errors ────────────────────────────────────────────────────────────────

export class DuplicateNumberError extends Error {
  constructor(number: string) {
    super(`Task number "${number}" is already in use.`);
    this.name = "DuplicateNumberError";
  }
}

function isConstraintError(error: unknown): boolean {
  return error instanceof Error && error.name === "ConstraintError";
}

// ── Writes ────────────────────────────────────────────────────────────────

function sanitize(input: TaskInput) {
  return {
    number: normalizeNumber(input.number),
    name: input.name.trim(),
    job: input.job.trim(),
    location: input.location.trim(),
    date: input.date,
    misc: input.misc.trim(),
    status: input.status,
  };
}

export async function createTask(input: TaskInput): Promise<string> {
  const fields = sanitize(input);
  const now = Date.now();
  const task: Task = {
    ...fields,
    id: crypto.randomUUID(),
    numberKey: fields.number.toLowerCase(),
    searchTokens: tokenize(fields.number, fields.name, fields.job, fields.location, fields.misc),
    createdAt: now,
    updatedAt: now,
    statusChangedAt: now,
    history: [{ status: fields.status, at: now }],
  };

  try {
    await db.tasks.add(task);
  } catch (error) {
    if (isConstraintError(error)) throw new DuplicateNumberError(fields.number);
    throw error;
  }
  return task.id;
}

export async function updateTask(id: string, input: TaskInput): Promise<void> {
  const fields = sanitize(input);
  const now = Date.now();

  try {
    await db.transaction("rw", db.tasks, async () => {
      const existing = await db.tasks.get(id);
      if (!existing) return;

      const statusChanged = existing.status !== fields.status;
      await db.tasks.put({
        ...existing,
        ...fields,
        numberKey: fields.number.toLowerCase(),
        searchTokens: tokenize(fields.number, fields.name, fields.job, fields.location, fields.misc),
        updatedAt: now,
        statusChangedAt: statusChanged ? now : existing.statusChangedAt,
        history: statusChanged
          ? [...existing.history, { status: fields.status, at: now }]
          : existing.history,
      });
    });
  } catch (error) {
    if (isConstraintError(error)) throw new DuplicateNumberError(fields.number);
    throw error;
  }
}

export async function deleteTask(id: string): Promise<void> {
  await db.tasks.delete(id);
}

// ── Reads ─────────────────────────────────────────────────────────────────

const byNewestUpdate = (a: Task, b: Task) => b.updatedAt - a.updatedAt;

/**
 * Instant search across the indexed token list, narrowed by status.
 * Every term must match a token prefix; a full-text substring scan only runs
 * when the indexed lookup finds nothing, so the common case stays index-only.
 */
export async function queryTasks(search: string, status: StatusFilter): Promise<Task[]> {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);

  if (terms.length === 0) {
    const rows = status === "all"
      ? await db.tasks.orderBy("updatedAt").reverse().toArray()
      : await db.tasks.where("status").equals(status).toArray();
    return status === "all" ? rows : rows.sort(byNewestUpdate);
  }

  const idsPerTerm = await Promise.all(
    terms.map((term) => db.tasks.where("searchTokens").startsWith(term).primaryKeys()),
  );

  let ids = idsPerTerm[0] ?? [];
  for (const next of idsPerTerm.slice(1)) {
    const allowed = new Set(next);
    ids = ids.filter((id) => allowed.has(id));
  }
  ids = [...new Set(ids)];

  let rows = ids.length > 0
    ? (await db.tasks.bulkGet(ids)).filter((task): task is Task => Boolean(task))
    : await db.tasks.filter((task) => terms.every((term) => haystack(task).includes(term))).toArray();

  if (status !== "all") rows = rows.filter((task) => task.status === status);
  return rows.sort(byNewestUpdate);
}

export function getTask(id: string): Promise<Task | undefined> {
  return db.tasks.get(id);
}

/** All task numbers, lowercased — cheap enough to keep live for uniqueness checks. */
export async function allNumberKeys(): Promise<string[]> {
  return (await db.tasks.orderBy("numberKey").keys()) as string[];
}
