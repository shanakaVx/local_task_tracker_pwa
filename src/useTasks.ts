import { useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { allNumberKeys, db, getTask, queryTasks, type StatusFilter, type Task } from "./db";

/**
 * Live task list for the current search + status filter.
 *
 * The previous result is kept on screen while a new query resolves, so typing
 * never flashes an empty list — only the very first load reports `loading`.
 */
export function useTaskList(search: string, status: StatusFilter): {
  tasks: Task[];
  loading: boolean;
} {
  const result = useLiveQuery(() => queryTasks(search, status), [search, status]);
  const previous = useRef<Task[] | undefined>(undefined);
  if (result) previous.current = result;

  return {
    tasks: result ?? previous.current ?? [],
    loading: result === undefined && previous.current === undefined,
  };
}

export function useTaskCount(): number | undefined {
  return useLiveQuery(() => db.tasks.count());
}

/** `undefined` while loading, `null` when no such task exists. */
export function useTask(id: string): Task | null | undefined {
  return useLiveQuery(async () => (await getTask(id)) ?? null, [id]);
}

export function useNumberKeys(): string[] {
  return useLiveQuery(allNumberKeys, []) ?? [];
}
