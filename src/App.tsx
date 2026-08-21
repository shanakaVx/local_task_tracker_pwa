import { useEffect, useId, useState } from "react";
import {
  ALL_STATUSES,
  createTask,
  deleteTask,
  DuplicateNumberError,
  numberKeyOf,
  updateTask,
  type Status,
  type StatusFilter,
  type Task,
  type TaskInput,
} from "./db";
import { useNumberKeys, useTask, useTaskCount, useTaskList } from "./useTasks";

// ── Types ──────────────────────────────────────────────────────────────────

type Page =
  | { view: "list" }
  | { view: "create" }
  | { view: "detail"; id: string }
  | { view: "edit"; id: string };

// ── Constants ──────────────────────────────────────────────────────────────

const SUCCESS_STATUSES: Status[] = ["handshake_done"];
const FAILURE_STATUSES: Status[] = ["we_rejected", "they_rejected", "timeout"];

function getStatusVariant(status: Status): "success" | "error" | "info" {
  if (SUCCESS_STATUSES.includes(status)) return "success";
  if (FAILURE_STATUSES.includes(status)) return "error";
  return "info";
}

function statusLabel(status: Status) {
  return status.replace(/_/g, " ");
}

function formatDate(ts: number) {
  const d = new Date(ts);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) +
    " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function formatDay(iso: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

// ── Online status ─────────────────────────────────────────────────────────

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);
  return online;
}

// ── StatusBadge ───────────────────────────────────────────────────────────

/** `size` only controls padding density — the label and dot are one fixed scale. */
function StatusBadge({ status, size = "sm" }: { status: Status; size?: "sm" | "md" }) {
  const variant = getStatusVariant(status);
  const base = "inline-flex items-center font-medium rounded-full capitalize leading-none whitespace-nowrap text-[length:medium]";
  const sizes = size === "sm" ? "px-2.5 py-1 gap-1.5" : "px-3 py-1.5 gap-2";
  const variants = {
    success: "bg-[#f0fdf4] text-[#15803d] ring-1 ring-[#bbf7d0]",
    error: "bg-[#fff1f2] text-[#be123c] ring-1 ring-[#fecdd3]",
    info: "bg-[#eff6ff] text-[#1d4ed8] ring-1 ring-[#bfdbfe]",
  };
  const dots = { success: "bg-[#22c55e]", error: "bg-[#f43f5e]", info: "bg-[#3b82f6]" };
  return (
    <span className={`${base} ${sizes} ${variants[variant]}`}>
      <span className={`rounded-full flex-shrink-0 size-3.5 ${dots[variant]}`} />
      {statusLabel(status)}
    </span>
  );
}

// ── LocationPin ───────────────────────────────────────────────────────────

function LocationPin({ className }: { className?: string }) {
  return (
    <svg
      className={`w-[1em] h-[1em] flex-shrink-0 ${className ?? ""}`}
      viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

// ── CardBg helper ─────────────────────────────────────────────────────────

function cardBg(status: Status) {
  const v = getStatusVariant(status);
  if (v === "success") return "bg-[#f0fdf4] border-[#bbf7d0]";
  if (v === "error") return "bg-[#fff5f5] border-[#fecdd3]";
  return "bg-white border-[#e4e6ea]";
}

// ── Input / Select / Textarea ─────────────────────────────────────────────

function Label({ htmlFor, children, required }: { htmlFor: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-[#374151] mb-1.5">
      {children}{required && <span className="text-[#ef4444] ml-0.5">*</span>}
    </label>
  );
}

function FieldError({ id, msg }: { id: string; msg?: string }) {
  if (!msg) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs text-[#dc2626] flex items-center gap-1">
      <span aria-hidden="true">⚠</span>{msg}
    </p>
  );
}

const inputCls = "w-full h-12 px-3.5 rounded-xl border border-[#e4e6ea] bg-white text-[#111318] text-base placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition-colors";
const selectCls = inputCls + " appearance-none cursor-pointer";
const errorCls = " border-[#ef4444] focus:border-[#ef4444] focus:ring-[#ef4444]/20";

function ChevronDown({ className }: { className?: string }) {
  return (
    <span className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[#9ca3af] ${className ?? "right-3.5"}`} aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </span>
  );
}

// ── DeleteDialog ──────────────────────────────────────────────────────────

function DeleteDialog({ taskName, busy, onConfirm, onCancel }: { taskName: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Delete task">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 z-10">
        <div className="w-12 h-12 rounded-full bg-[#fff1f2] flex items-center justify-center mb-4">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#be123c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4h6v2" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-[#111318] mb-1">Delete task?</h3>
        <p className="text-sm text-[#6b7280] mb-6">
          "<span className="font-medium text-[#374151]">{taskName}</span>" will be permanently removed from this device.
        </p>
        <div className="flex gap-3">
          <button onClick={onCancel} disabled={busy} className="flex-1 h-11 rounded-xl border border-[#e4e6ea] text-sm font-medium text-[#374151] hover:bg-[#f9fafb] transition-colors disabled:opacity-50">Cancel</button>
          <button onClick={onConfirm} disabled={busy} className="flex-1 h-11 rounded-xl bg-[#dc2626] text-sm font-medium text-white hover:bg-[#b91c1c] transition-colors disabled:opacity-50">{busy ? "Deleting…" : "Delete"}</button>
        </div>
      </div>
    </div>
  );
}

// ── Back button ───────────────────────────────────────────────────────────

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6b7280] hover:text-[#111318] transition-colors min-h-[44px] px-1 -ml-1">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M12 5l-7 7 7 7" />
      </svg>
      Back
    </button>
  );
}

// ── Page shell ────────────────────────────────────────────────────────────

function PageHeader({ children }: { children: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 bg-[#f5f6f8]/90 backdrop-blur-md border-b border-[#e4e6ea] safe-top">
      <div className="max-w-[800px] mx-auto px-4 py-3">{children}</div>
    </header>
  );
}

// ── TaskForm ──────────────────────────────────────────────────────────────

interface TaskFormErrors { number?: string; name?: string; form?: string }

function TaskForm({
  initial, takenNumberKeys, submitLabel, onSubmit, onCancel,
}: {
  initial: TaskInput;
  /** Lowercased numbers already used by *other* tasks. */
  takenNumberKeys: string[];
  submitLabel: string;
  onSubmit: (data: TaskInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<TaskInput>(initial);
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const uid = useId();
  const fieldId = (name: string) => `${uid}-${name}`;

  function set(field: keyof TaskInput, value: string) {
    setForm(f => ({ ...f, [field]: value }));
    if (touched[field]) validate({ ...form, [field]: value });
  }

  function validate(data: TaskInput = form): boolean {
    const e: TaskFormErrors = {};
    if (!data.number.trim()) e.number = "Task number is required.";
    else if (takenNumberKeys.includes(numberKeyOf(data.number))) e.number = "This number is already in use.";
    if (!data.name.trim()) e.name = "Task name is required.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ number: true, name: true });
    if (!validate() || submitting) return;

    setSubmitting(true);
    try {
      await onSubmit(form);
    } catch (error) {
      if (error instanceof DuplicateNumberError) {
        setErrors(prev => ({ ...prev, number: "This number is already in use." }));
      } else {
        console.error(error);
        setErrors(prev => ({ ...prev, form: "Could not save this task. Please try again." }));
      }
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Status */}
      <div>
        <Label htmlFor={fieldId("status")}>Status</Label>
        <div className="relative">
          <select id={fieldId("status")} value={form.status} onChange={e => set("status", e.target.value)} className={selectCls}>
            {ALL_STATUSES.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
          <ChevronDown />
        </div>
      </div>
      {/* Number */}
      <div>
        <Label htmlFor={fieldId("number")} required>Number</Label>
        <input
          id={fieldId("number")}
          type="text"
          value={form.number}
          placeholder="e.g. TK-007"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(errors.number)}
          aria-describedby={errors.number ? fieldId("number-error") : undefined}
          className={inputCls + (errors.number ? errorCls : "")}
          onChange={e => set("number", e.target.value)}
          onBlur={() => { setTouched(t => ({ ...t, number: true })); validate(); }}
        />
        <FieldError id={fieldId("number-error")} msg={errors.number} />
      </div>
      {/* Name */}
      <div>
        <Label htmlFor={fieldId("name")} required>Name</Label>
        <input
          id={fieldId("name")}
          type="text"
          value={form.name}
          placeholder="Describe the task"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? fieldId("name-error") : undefined}
          className={inputCls + (errors.name ? errorCls : "")}
          onChange={e => set("name", e.target.value)}
          onBlur={() => { setTouched(t => ({ ...t, name: true })); validate(); }}
        />
        <FieldError id={fieldId("name-error")} msg={errors.name} />
      </div>
      {/* Job */}
      <div>
        <Label htmlFor={fieldId("job")}>Job</Label>
        <input id={fieldId("job")} type="text" value={form.job} placeholder="e.g. Operations" className={inputCls} onChange={e => set("job", e.target.value)} />
      </div>
      {/* Location */}
      <div>
        <Label htmlFor={fieldId("location")}>Location</Label>
        <input id={fieldId("location")} type="text" value={form.location} placeholder="e.g. Bay 4, North Warehouse" className={inputCls} onChange={e => set("location", e.target.value)} />
      </div>
      {/* Date */}
      <div>
        <Label htmlFor={fieldId("date")}>Date</Label>
        <input id={fieldId("date")} type="date" value={form.date} className={inputCls} onChange={e => set("date", e.target.value)} />
      </div>
      {/* Misc */}
      <div>
        <Label htmlFor={fieldId("misc")}>Notes</Label>
        <textarea
          id={fieldId("misc")}
          value={form.misc}
          placeholder="Any additional notes…"
          rows={4}
          className="w-full px-3.5 py-3 rounded-xl border border-[#e4e6ea] bg-white text-[#111318] text-base placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition-colors resize-none"
          onChange={e => set("misc", e.target.value)}
        />
      </div>
      {errors.form && (
        <p role="alert" className="text-sm text-[#be123c] bg-[#fff1f2] border border-[#fecdd3] rounded-xl px-3.5 py-3">{errors.form}</p>
      )}
      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
        <button type="button" onClick={onCancel} disabled={submitting} className="flex-1 h-12 rounded-xl border border-[#e4e6ea] text-sm font-medium text-[#374151] hover:bg-[#f9fafb] transition-colors disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={submitting} className="flex-1 h-12 rounded-xl bg-[#2563eb] text-sm font-semibold text-white hover:bg-[#1d4ed8] transition-colors shadow-sm disabled:opacity-60">
          {submitting ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

// ── ListPage ──────────────────────────────────────────────────────────────

function TaskCardSkeleton() {
  return (
    <li className="rounded-2xl border border-[#e4e6ea] bg-white px-4 py-3.5 animate-pulse">
      <div className="h-2.5 w-20 rounded bg-[#eef0f3]" />
      <div className="h-3.5 w-2/3 rounded bg-[#eef0f3] mt-2.5" />
      <div className="h-2.5 w-28 rounded bg-[#eef0f3] mt-2.5" />
    </li>
  );
}

function ListPage({
  search, filter, onSearch, onFilter, onSelect, onCreate,
}: {
  search: string;
  filter: StatusFilter;
  onSearch: (value: string) => void;
  onFilter: (value: StatusFilter) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  const { tasks, loading } = useTaskList(search, filter);
  const total = useTaskCount();
  const online = useOnline();
  const filtering = search.trim() !== "" || filter !== "all";

  return (
    <div className="min-h-full flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-[#f5f6f8]/90 backdrop-blur-md border-b border-[#e4e6ea] safe-top">
        <div className="max-w-[800px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-[#111318]" style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}>Task Tracker</h1>
            <p className="text-xs text-[#9ca3af] mt-0.5">
              {total === undefined ? "Loading…" : `${total} ${total === 1 ? "task" : "tasks"} total`}
              {filtering && !loading && <span> · {tasks.length} shown</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!online && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#f3f4f6] text-[11px] font-medium text-[#6b7280] ring-1 ring-[#e4e6ea]" title="Your tasks are stored on this device and stay available offline.">
                <span className="w-1.5 h-1.5 rounded-full bg-[#9ca3af]" aria-hidden="true" />
                Offline
              </span>
            )}
            <button
              onClick={onCreate}
              className="hidden sm:inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#2563eb] text-sm font-semibold text-white hover:bg-[#1d4ed8] transition-colors shadow-sm"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              New Task
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[800px] w-full mx-auto px-4 py-4 pb-28">
        {/* Search + Filter */}
        <div className="flex flex-col sm:flex-row gap-2 mb-4">
          <div className="relative flex-1">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9ca3af]" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={e => onSearch(e.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
              autoComplete="off"
              spellCheck={false}
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#e4e6ea] bg-white text-sm text-[#111318] placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition-colors [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearch("")}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[#9ca3af] hover:text-[#374151] hover:bg-[#f3f4f6] transition-colors"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
            )}
          </div>
          <div className="relative">
            <select
              value={filter}
              onChange={e => onFilter(e.target.value as StatusFilter)}
              aria-label="Filter by status"
              className="w-full sm:w-auto h-11 pl-3 pr-8 rounded-xl border border-[#e4e6ea] bg-white text-sm text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition-colors appearance-none cursor-pointer"
            >
              <option value="all">All statuses</option>
              {ALL_STATUSES.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
            <ChevronDown className="right-2.5" />
          </div>
        </div>

        {/* Task list */}
        {loading ? (
          <ul className="space-y-2">
            {[0, 1, 2, 3].map(i => <TaskCardSkeleton key={i} />)}
          </ul>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-white border border-[#e4e6ea] flex items-center justify-center mb-4 shadow-sm">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="2" /><path d="M9 12h6M9 16h4" />
              </svg>
            </div>
            <p className="text-sm font-medium text-[#374151]">No tasks found</p>
            <p className="text-xs text-[#9ca3af] mt-1">{filtering ? "Try adjusting your search or filter." : "Create your first task to get started."}</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {tasks.map(task => (
              <li key={task.id}>
                <button
                  onClick={() => onSelect(task.id)}
                  className={`w-full text-left rounded-2xl border px-4 py-3.5 transition-all hover:shadow-md active:scale-[0.99] cursor-pointer ${cardBg(task.status)}`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[length:medium] font-mono font-medium text-[#9ca3af]">{task.number}</span>
                      {task.job && <span className="text-[length:medium] text-[#9ca3af] truncate">· {task.job}</span>}
                    </div>
                    {/* Narrow screens show this badge at the foot of the card instead. */}
                    <div className="hidden sm:block">
                      <StatusBadge status={task.status} />
                    </div>
                  </div>
                  <p className="text-[length:x-large] font-semibold text-[#111318] leading-snug truncate">{task.name}</p>
                  {task.location && (
                    <p className="text-[length:large] text-[#6b7280] leading-snug mt-1 flex items-center gap-1.5">
                      <LocationPin className="text-[#9ca3af]" />
                      <span className="truncate">{task.location}</span>
                    </p>
                  )}
                  <p className="text-xs text-[#9ca3af] mt-2">{formatDate(task.updatedAt)}</p>
                  <div className="sm:hidden mt-2.5">
                    <StatusBadge status={task.status} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {/* FAB */}
      <button
        onClick={onCreate}
        className="sm:hidden fixed safe-fab right-4 z-30 flex items-center gap-2 h-14 px-5 rounded-2xl bg-[#2563eb] text-sm font-semibold text-white shadow-lg hover:bg-[#1d4ed8] transition-colors active:scale-95"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        New Task
      </button>
    </div>
  );
}

// ── Loading / not found states ────────────────────────────────────────────

function LoadingPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-full">
      <PageHeader><BackButton onClick={onBack} /></PageHeader>
      <main className="max-w-[800px] mx-auto px-4 py-6 animate-pulse">
        <div className="h-3 w-16 rounded bg-[#eef0f3]" />
        <div className="h-6 w-2/3 rounded bg-[#eef0f3] mt-3" />
        <div className="h-40 rounded-2xl bg-white border border-[#e4e6ea] mt-6" />
      </main>
    </div>
  );
}

function NotFoundPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-full">
      <PageHeader><BackButton onClick={onBack} /></PageHeader>
      <main className="max-w-[800px] mx-auto px-4 py-20 text-center">
        <p className="text-sm font-medium text-[#374151]">This task no longer exists</p>
        <p className="text-xs text-[#9ca3af] mt-1">It may have been deleted on this device.</p>
        <button onClick={onBack} className="mt-6 h-12 px-6 rounded-xl bg-[#2563eb] text-sm font-semibold text-white hover:bg-[#1d4ed8] transition-colors shadow-sm">Back to tasks</button>
      </main>
    </div>
  );
}

// ── DetailPage ────────────────────────────────────────────────────────────

function Field({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div className="py-4 border-b border-[#f0f1f3] last:border-0">
      <p className="text-xs font-medium text-[#9ca3af] uppercase tracking-wide mb-1">{label}</p>
      <p className="text-base text-[#111318] leading-relaxed whitespace-pre-wrap">{value}</p>
    </div>
  );
}

function DetailPage({
  task, onEdit, onDelete, onBack,
}: { task: Task; onEdit: () => void; onDelete: () => Promise<void>; onBack: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function confirmDelete() {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  }

  const timeline = [...task.history].reverse();

  return (
    <div className="min-h-full">
      {confirming && (
        <DeleteDialog
          taskName={task.name}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
      <PageHeader><BackButton onClick={onBack} /></PageHeader>

      <main className="max-w-[800px] mx-auto px-4 py-6 pb-10 safe-bottom">
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[length:medium] font-mono font-medium text-[#9ca3af]">{task.number}</span>
          </div>
          <h2 className="text-[length:x-large] font-bold text-[#111318] leading-tight" style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}>{task.name}</h2>
          {task.location && (
            <p className="text-[length:large] text-[#374151] leading-snug mt-2 flex items-center gap-1.5">
              <LocationPin className="text-[#9ca3af]" />
              <span>{task.location}</span>
            </p>
          )}
          <div className="mt-3">
            <StatusBadge status={task.status} size="md" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#e4e6ea] shadow-sm px-4 mb-6">
          <Field label="Job" value={task.job} />
          <Field label="Date" value={formatDay(task.date)} />
          <Field label="Notes" value={task.misc} />
          <Field label="In this status since" value={formatDate(task.statusChangedAt)} />
          <Field label="Created" value={formatDate(task.createdAt)} />
          <div className="py-4">
            <p className="text-xs font-medium text-[#9ca3af] uppercase tracking-wide mb-1">Last Updated</p>
            <p className="text-base text-[#111318]">{formatDate(task.updatedAt)}</p>
          </div>
        </div>

        {timeline.length > 1 && (
          <section className="mb-6">
            <h3 className="text-xs font-medium text-[#9ca3af] uppercase tracking-wide mb-2 px-1">Status history</h3>
            <ol className="bg-white rounded-2xl border border-[#e4e6ea] shadow-sm px-4 py-2">
              {timeline.map((entry, i) => (
                <li key={`${entry.at}-${i}`} className="flex items-center justify-between gap-3 py-3 border-b border-[#f0f1f3] last:border-0">
                  <StatusBadge status={entry.status} />
                  <span className="text-xs text-[#9ca3af] flex-shrink-0">{formatDate(entry.at)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button onClick={onEdit} className="flex-1 h-12 rounded-xl bg-[#2563eb] text-sm font-semibold text-white hover:bg-[#1d4ed8] transition-colors shadow-sm">Edit Task</button>
          <button onClick={() => setConfirming(true)} className="flex-1 h-12 rounded-xl border border-[#fecdd3] bg-[#fff1f2] text-sm font-medium text-[#be123c] hover:bg-[#ffe4e6] transition-colors">Delete Task</button>
        </div>
      </main>
    </div>
  );
}

function DetailRoute({
  id, onEdit, onDeleted, onBack,
}: { id: string; onEdit: () => void; onDeleted: () => void; onBack: () => void }) {
  const task = useTask(id);

  if (task === undefined) return <LoadingPage onBack={onBack} />;
  if (task === null) return <NotFoundPage onBack={onBack} />;

  return (
    <DetailPage
      task={task}
      onEdit={onEdit}
      onDelete={async () => {
        await deleteTask(id);
        onDeleted();
      }}
      onBack={onBack}
    />
  );
}

// ── CreatePage ────────────────────────────────────────────────────────────

function CreatePage({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const takenNumberKeys = useNumberKeys();

  return (
    <div className="min-h-full">
      <PageHeader><BackButton onClick={onCancel} /></PageHeader>
      <main className="max-w-[800px] mx-auto px-4 py-6 pb-10 safe-bottom">
        <h2 className="text-2xl font-bold text-[#111318] mb-6" style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}>New Task</h2>
        <div className="bg-white rounded-2xl border border-[#e4e6ea] shadow-sm p-5">
          <TaskForm
            initial={{ number: "", name: "", job: "", location: "", date: "", misc: "", status: "new" }}
            takenNumberKeys={takenNumberKeys}
            submitLabel="Create Task"
            onSubmit={async data => onCreated(await createTask(data))}
            onCancel={onCancel}
          />
        </div>
      </main>
    </div>
  );
}

// ── EditPage ──────────────────────────────────────────────────────────────

function EditPage({ task, onSaved, onCancel }: { task: Task; onSaved: () => void; onCancel: () => void }) {
  const takenNumberKeys = useNumberKeys().filter(key => key !== task.numberKey);

  return (
    <div className="min-h-full">
      <PageHeader><BackButton onClick={onCancel} /></PageHeader>
      <main className="max-w-[800px] mx-auto px-4 py-6 pb-10 safe-bottom">
        <h2 className="text-2xl font-bold text-[#111318] mb-1" style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}>Edit Task</h2>
        <p className="text-sm text-[#9ca3af] mb-6 font-mono">{task.number}</p>
        <div className="bg-white rounded-2xl border border-[#e4e6ea] shadow-sm p-5">
          <TaskForm
            initial={{ number: task.number, name: task.name, job: task.job, location: task.location, date: task.date, misc: task.misc, status: task.status }}
            takenNumberKeys={takenNumberKeys}
            submitLabel="Save Changes"
            onSubmit={async data => {
              await updateTask(task.id, data);
              onSaved();
            }}
            onCancel={onCancel}
          />
        </div>
      </main>
    </div>
  );
}

function EditRoute({ id, onSaved, onCancel, onBack }: { id: string; onSaved: () => void; onCancel: () => void; onBack: () => void }) {
  const task = useTask(id);

  if (task === undefined) return <LoadingPage onBack={onBack} />;
  if (task === null) return <NotFoundPage onBack={onBack} />;

  return <EditPage task={task} onSaved={onSaved} onCancel={onCancel} />;
}

// ── App ───────────────────────────────────────────────────────────────────

export default function App() {
  const [page, setPage] = useState<Page>({ view: "list" });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const goList = () => setPage({ view: "list" });

  switch (page.view) {
    case "create":
      return (
        <CreatePage
          onCreated={id => setPage({ view: "detail", id })}
          onCancel={goList}
        />
      );

    case "detail":
      return (
        <DetailRoute
          id={page.id}
          onEdit={() => setPage({ view: "edit", id: page.id })}
          onDeleted={goList}
          onBack={goList}
        />
      );

    case "edit":
      return (
        <EditRoute
          id={page.id}
          onSaved={() => setPage({ view: "detail", id: page.id })}
          onCancel={() => setPage({ view: "detail", id: page.id })}
          onBack={goList}
        />
      );

    default:
      return (
        <ListPage
          search={search}
          filter={filter}
          onSearch={setSearch}
          onFilter={setFilter}
          onSelect={id => setPage({ view: "detail", id })}
          onCreate={() => setPage({ view: "create" })}
        />
      );
  }
}
