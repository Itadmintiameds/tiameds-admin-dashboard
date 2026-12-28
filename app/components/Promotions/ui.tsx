"use client";

import { ReactNode, useCallback, useEffect, useState } from "react";
import { toast } from "./toast";

export const btn = "rounded-lg border border-[#4B0082] px-3 py-1.5 text-xs font-semibold text-[#4B0082] hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-40";
export const btnPrimary = "rounded-lg bg-[#4B0082] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40";
export const btnDanger = "rounded-lg border border-red-600 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40";
export const input = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm";

/** Loads data for a panel; `reload` after a change. `load` is re-run when `key` changes. */
export function useLoad<T>(load: () => Promise<T>, key: string = "") {
  const [state, setState] = useState<{ data: T | null; error: string; key: string }>({ data: null, error: "", key });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => !cancelled && setState({ data, error: "", key }))
      .catch((e: Error) => !cancelled && setState({ data: null, error: e.message, key }));
    return () => {
      cancelled = true;
    };
    // `load` is usually an inline function; `key` says when its inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : "", reload };
}

/** Runs one admin action with a toast for the outcome. */
export async function act(action: () => Promise<unknown>, done: string, after?: () => void) {
  try {
    await action();
    toast.success(done);
    after?.();
  } catch (e) {
    toast.error((e as Error).message);
  }
}

export function Panel({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
      <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>
    </div>
  );
}

export function Status({ value }: { value: string }) {
  const tone = /^(LIVE|ACTIVE|APPROVED|PAID)$/.test(value)
    ? "bg-green-100 text-green-800"
    : /PENDING|AWAITING|UPCOMING/.test(value)
      ? "bg-amber-100 text-amber-800"
      : /REJECTED|CANCELLED|EXPIRED|REVOKED/.test(value)
        ? "bg-red-100 text-red-700"
        : "bg-gray-100 text-gray-700";
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{value.replace(/_/g, " ")}</span>;
}

export function Table({ head, rows, error, empty = "Nothing to show yet." }: {
  head: string[];
  /** null while loading. */
  rows: ReactNode[][] | null;
  error?: string;
  empty?: string;
}) {
  if (error) return <p className="py-4 text-sm text-red-700">{error}</p>;
  if (!rows) return <p className="py-4 text-sm text-gray-500">Loading...</p>;
  if (rows.length === 0) return <p className="py-4 text-sm text-gray-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-xs text-gray-500">
            {head.map((h) => (
              <th key={h} className="px-2 py-2 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-b border-gray-100 align-top">
              {cells.map((cell, j) => (
                <td key={j} className="px-2 py-2">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  if (totalPages < 2) return null;
  // First, last and the neighbours of the current page; -1 marks a gap.
  const numbers: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    if (i === 0 || i === totalPages - 1 || Math.abs(i - page) <= 1) numbers.push(i);
    else if (numbers[numbers.length - 1] !== -1) numbers.push(-1);
  }
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm text-gray-600">
      <button type="button" className={btn} disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
      {numbers.map((n, i) =>
        n === -1 ? (
          <span key={`gap-${i}`}>...</span>
        ) : (
          <button key={n} type="button" aria-current={n === page ? "page" : undefined} className={n === page ? `${btn} !bg-[#4B0082] !text-white` : btn} onClick={() => onPage(n)}>
            {n + 1}
          </button>
        )
      )}
      <button type="button" className={btn} disabled={page + 1 >= totalPages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

/** Tabbed sections. All panels stay mounted so unsaved form input survives a tab switch. */
export function Tabs({ label, tabs }: { label: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0].id);
  return (
    <>
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 border-b border-gray-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            onClick={() => setActive(t.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${active === t.id ? "border-[#4B0082] text-[#4B0082]" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" hidden={active !== t.id}>
          {t.content}
        </div>
      ))}
    </>
  );
}

export const PAGE_SIZES = [10, 20, 50];

/** Row count, rows-per-page picker and page buttons under a paged table. */
export function ListFooter({ page, size, total, shown, totalPages, onPage, onSize }: {
  page: number;
  size: number;
  total: number;
  shown: number;
  totalPages: number;
  onPage: (p: number) => void;
  onSize: (size: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
      <label className="flex items-center gap-2">
        Showing {page * size + 1}-{page * size + shown} of {total}. Rows per page
        <select className={`${input} !w-auto`} value={size} onChange={(e) => { onSize(Number(e.target.value)); onPage(0); }}>
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <Pager page={page} totalPages={totalPages} onPage={onPage} />
    </div>
  );
}

export interface Field {
  name: string;
  label: string;
  type?: "number" | "text" | "date" | "checkbox" | "textarea" | "select";
  options?: { value: string; label: string }[];
  required?: boolean;
  step?: string;
  hint?: string;
  /** Section heading; consecutive fields with the same group are laid out together. */
  group?: string;
}

export type Values = Record<string, unknown>;

/** A form built from a field list. Blank optional fields are sent as null; numbers are sent as numbers. */
export function Form({ fields, initial, submitLabel, onSubmit, onCancel, footnote }: {
  fields: Field[];
  initial?: Values;
  submitLabel: string;
  onSubmit: (values: Values) => Promise<unknown>;
  onCancel?: () => void;
  /** Shown beside the buttons, e.g. who last saved. */
  footnote?: ReactNode;
}) {
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial?.[f.name] ?? (f.type === "checkbox" ? false : "")]))
  );
  const [busy, setBusy] = useState(false);
  const set = (name: string, value: unknown) => setValues((v) => ({ ...v, [name]: value }));

  const grouped = fields.some((f) => f.group);
  const sections: { title?: string; fields: Field[] }[] = [];
  for (const f of fields) {
    const last = sections[sections.length - 1];
    if (last && last.title === f.group) last.fields.push(f);
    else sections.push({ title: f.group, fields: [f] });
  }

  const control = (f: Field) => {
    const value = values[f.name];
    const common = { id: f.name, required: f.required, className: input };
    if (f.type === "checkbox") {
      return (
        <label
          key={f.name}
          className={grouped ? "col-span-full flex items-start gap-3 rounded-lg border border-purple-100 bg-purple-50/60 px-4 py-3 text-sm font-semibold text-gray-800" : "flex items-center gap-2 self-end py-2 text-sm font-medium text-gray-700"}
        >
          <input type="checkbox" className={grouped ? "mt-0.5 h-4 w-4 accent-[#4B0082]" : undefined} checked={Boolean(value)} onChange={(e) => set(f.name, e.target.checked)} />
          <span>
            {f.label}
            {f.hint && <span className="mt-0.5 block text-xs font-normal text-gray-500">{f.hint}</span>}
          </span>
        </label>
      );
    }
    return (
      <label key={f.name} className="text-xs font-semibold text-gray-600">
        {f.label}
        {f.required && <span className="text-red-600"> *</span>}
        <div className="mt-1 font-normal">
          {f.type === "select" ? (
            <select {...common} value={String(value)} onChange={(e) => set(f.name, e.target.value)}>
              <option value="">Select...</option>
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          ) : f.type === "textarea" ? (
            <textarea {...common} rows={2} value={String(value)} onChange={(e) => set(f.name, e.target.value)} />
          ) : (
            <input
              {...common}
              type={f.type ?? "text"}
              step={f.step}
              min={f.type === "number" ? 0 : undefined}
              value={String(value)}
              onChange={(e) => set(f.name, e.target.value)}
            />
          )}
        </div>
        {f.hint && <span className="mt-1 block text-[11px] font-normal text-gray-400">{f.hint}</span>}
      </label>
    );
  };

  return (
    <form
      className={grouped ? "space-y-5" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const body = Object.fromEntries(
          fields.map((f) => {
            const value = values[f.name];
            if (f.type === "checkbox") return [f.name, Boolean(value)];
            if (value === "") return [f.name, null];
            return [f.name, f.type === "number" ? Number(value) : value];
          })
        );
        setBusy(true);
        await onSubmit(body);
        setBusy(false);
        if (!initial) {
          form.reset();
          setValues(Object.fromEntries(fields.map((f) => [f.name, f.type === "checkbox" ? false : ""])));
        }
      }}
    >
      {grouped
        ? sections.map((section) => (
            <fieldset key={section.title ?? section.fields[0].name}>
              {section.title && <legend className="mb-2 text-sm font-semibold text-gray-900">{section.title}</legend>}
              <div className="grid items-start gap-4 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">{section.fields.map(control)}</div>
            </fieldset>
          ))
        : fields.map(control)}
      <div className={grouped ? "flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4" : "flex items-end gap-2 sm:col-span-2 lg:col-span-3"}>
        {grouped && <p className="text-xs text-gray-400">{footnote}</p>}
        <div className="flex gap-2">
          <button type="submit" className={btnPrimary} disabled={busy}>{submitLabel}</button>
          {onCancel && <button type="button" className={btn} onClick={onCancel}>Cancel</button>}
        </div>
      </div>
    </form>
  );
}

export const money = (v: number | null | undefined) => (v == null ? "-" : `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`);
export const when = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "-";

export const askPaymentReference = () => window.prompt("Payment reference received from the seller:")?.trim();
