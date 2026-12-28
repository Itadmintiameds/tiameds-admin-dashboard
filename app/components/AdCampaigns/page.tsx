"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopHeader from "@/app/components/TopHeader";
import Modal from "@/app/components/AdModal";
import Sidebar from "@/app/components/Sidebar";
import BannerAdsSwitch from "@/app/components/BannerAdsSwitch";
import {
  AdCalendarRow,
  AdCampaign,
  AdReport,
  AdSlot,
  AdSlotInput,
  AuditEntry,
  BlockedSeller,
  CampaignStatus,
  PageResult,
  adErrorMessage,
  blockSeller,
  campaignAction,
  createSlot,
  downloadCampaignsCsv,
  getAudit,
  getCalendar,
  getCampaign,
  getReport,
  getSettings,
  listBlockedSellers,
  listSlots,
  resolveImage,
  saveSettings,
  searchCampaigns,
  unblockSeller,
  updateSlot,
} from "@/app/lib/adsApi";

type Tab = "requests" | "payments" | "slots" | "calendar" | "reports" | "settings" | "audit";
const TABS: { key: Tab; label: string }[] = [
  { key: "requests", label: "Seller requests" },
  { key: "payments", label: "Payments" },
  { key: "slots", label: "Slots & pricing" },
  { key: "calendar", label: "Calendar" },
  { key: "reports", label: "Reports" },
  { key: "settings", label: "Settings & sellers" },
  { key: "audit", label: "Audit log" },
];

const card = "rounded-2xl bg-white p-4 shadow-[0_10px_40px_rgba(0,0,0,0.08)]";
const input = "w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#7c3aed] focus:ring-2 focus:ring-purple-100";
const lbl = "mb-1 block text-xs font-semibold text-[#4B0082]";
const sectionTitle = "mb-2 text-xs font-bold uppercase tracking-wide text-gray-500";
const rows = "divide-y divide-gray-100 rounded-lg border border-gray-100 text-sm";
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-1.5">
      <dt className="shrink-0 text-gray-500">{label}</dt>
      <dd className="break-words text-right font-medium text-gray-900">{value}</dd>
    </div>
  );
}

type DialogField = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "number" | "select";
  required?: boolean;
  placeholder?: string;
  help?: string;
  value?: string;
  options?: string[];
};

/** A proper form in a popup, used instead of browser prompt() boxes. */
function ActionDialog({ title, intro, fields, submitLabel, danger = false, busy = false, onSubmit, onCancel }: {
  title: string;
  intro?: React.ReactNode;
  fields: DialogField[];
  submitLabel: string;
  danger?: boolean;
  busy?: boolean;
  onSubmit: (values: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? f.options?.[0] ?? ""])));
  const set = (k: string, v: string) => setValues((x) => ({ ...x, [k]: v }));
  return (
    <Modal onClose={onCancel} z="z-[60]">
      <form
        className="pr-8"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])));
        }}
      >
        <h2 className="text-lg font-bold text-[#4B0082]">{title}</h2>
        {intro && <div className="mt-2 text-sm text-gray-600">{intro}</div>}
        <div className="mt-4 space-y-4">
          {fields.map((f, i) => (
            <div key={f.name}>
              <label className={lbl} htmlFor={`dlg-${f.name}`}>{f.label}{f.required ? " *" : ""}</label>
              {f.type === "textarea" ? (
                <textarea id={`dlg-${f.name}`} rows={3} required={f.required} autoFocus={i === 0} placeholder={f.placeholder} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} className={input} />
              ) : f.type === "select" ? (
                <select id={`dlg-${f.name}`} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} className={input}>
                  {f.options?.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input id={`dlg-${f.name}`} type={f.type === "number" ? "number" : "text"} step={f.type === "number" ? "0.01" : undefined} min={f.type === "number" ? "0" : undefined}
                  required={f.required} autoFocus={i === 0} placeholder={f.placeholder} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} className={input} />
              )}
              {f.help && <p className="mt-1 text-xs text-gray-500">{f.help}</p>}
            </div>
          ))}
        </div>
        <div className="mt-6 flex justify-end gap-2 border-t border-gray-100 pt-4">
          <button type="button" className={btn} onClick={onCancel}>Cancel</button>
          <button className={danger ? "rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50" : btnPrimary} disabled={busy}>{busy ? "Working..." : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

const btn = "rounded-lg border border-purple-200 px-3 py-1.5 text-xs font-semibold text-[#4B0082] hover:bg-purple-50 disabled:opacity-50";
const btnPrimary = "rounded-xl bg-[#4B0082] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3a0066] disabled:opacity-50";
const ICON = { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const IconPause = () => <svg {...ICON} aria-hidden><path d="M8 5v14M16 5v14" /></svg>;
const IconEdit = () => <svg {...ICON} aria-hidden><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>;
const IconDelete = () => <svg {...ICON} aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
const btnIcon = "inline-flex items-center gap-1.5";
const btnDanger = "rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50";

const STATUS_STYLE: Record<CampaignStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-600",
  SUBMITTED: "bg-amber-100 text-amber-700",
  CHANGES_REQUESTED: "bg-orange-100 text-orange-700",
  APPROVED: "bg-blue-100 text-blue-700",
  SCHEDULED: "bg-indigo-100 text-indigo-700",
  LIVE: "bg-green-100 text-green-700",
  PAUSED: "bg-yellow-100 text-yellow-800",
  EXPIRED: "bg-gray-200 text-gray-600",
  REJECTED: "bg-red-100 text-red-700",
  CANCELLED: "bg-red-50 text-red-600",
};

const money = (n?: number | null) => `₹${(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (s?: string | null) => (s ? new Date(s).toLocaleString() : "-");
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

function StatusBadge({ status }: { status: CampaignStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[status]}`}>{status.replace("_", " ")}</span>;
}

type Fail = (e: unknown, fallback: string) => void;
type Notify = (kind: "ok" | "error", text: string) => void;

export default function AdCampaignsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("requests");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // Notices fade away on their own: confirmations after 4 seconds, errors after 8.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), message.kind === "ok" ? 4000 : 8000);
    return () => clearTimeout(t);
  }, [message]);
  const notify = useCallback<Notify>((kind, text) => setMessage({ kind, text }), []);
  const fail = useCallback<Fail>((e, fallback) => setMessage({ kind: "error", text: adErrorMessage(e, fallback) }), []);

  return (
    <div className="flex bg-gray-50 min-h-screen font-sans">
      <Sidebar activeCategory="adcampaigns" activeType="adcampaigns" onSelect={(cat, type) => router.push(`/components/AdminDashboard?category=${cat}&tab=${type}`)} />
      <div className="flex-1 ml-64 flex flex-col min-h-screen relative">
        <TopHeader onLogout={() => router.push("/")} />
        <main className="flex-1 bg-[#F7F2FB] px-5 pb-8 pt-6 overflow-y-auto">
          <div className="w-full space-y-4">
            <BannerAdsSwitch current="sellers" />
            <div className={card}>
              <h1 className="text-2xl font-bold text-[#2D0066]">Banner Ads</h1>
              <p className="mt-0.5 text-xs text-gray-500">Review seller ad requests, record payments, manage slots and prices, and see what the ads earn.</p>
              <div className="mt-3 flex flex-wrap gap-1.5" role="tablist">
                {TABS.map((t) => (
                  <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setMessage(null); }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === t.key ? "bg-[#4B0082] text-white" : "border border-purple-200 text-[#4B0082] hover:bg-purple-50"}`}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            {message && (
              <div role="status" className={`rounded-2xl px-4 py-3 text-sm font-medium ${message.kind === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{message.text}</div>
            )}
            {tab === "requests" && <Requests notify={notify} fail={fail} />}
            {tab === "payments" && <Payments notify={notify} fail={fail} />}
            {tab === "slots" && <Slots notify={notify} fail={fail} />}
            {tab === "calendar" && <Calendar fail={fail} />}
            {tab === "reports" && <Reports fail={fail} />}
            {tab === "settings" && <SettingsPanel notify={notify} fail={fail} />}
            {tab === "audit" && <Audit fail={fail} />}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Compact request details: header summary, key numbers, tabs and an action bar. */
function RequestDetail({ c, actions }: { c: AdCampaign; actions: React.ReactNode }) {
  const [tab, setTab] = useState<"details" | "payment" | "history">("details");
  const paid = c.paymentStatus !== "UNPAID";
  return (
    <div className="-m-6 text-[13px]">
      <div className="flex items-start gap-3 p-4 pb-3 pr-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={resolveImage(c.imageUrl)} alt={c.altText ?? ""} className="h-14 w-14 shrink-0 rounded-lg border border-gray-200 bg-gray-50 object-cover" />
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-[#4B0082]">{c.title} <StatusBadge status={c.status} /></h2>
          <p className="mt-0.5 text-xs text-gray-500">Request #{c.id} · {c.sellerName} ({c.sellerId})</p>
        </div>
      </div>

      {(c.adminNote || c.rejectionReason) && (
        <div className="space-y-1.5 px-4">
          {c.adminNote && <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800"><b>Note to seller:</b> {c.adminNote}</p>}
          {c.rejectionReason && <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700"><b>Rejected:</b> {c.rejectionReason}</p>}
        </div>
      )}

      <div className="mx-4 mt-2 grid grid-cols-2 divide-x divide-gray-100 rounded-lg border border-gray-200 sm:grid-cols-4">
        {[
          { k: "Slot", v: c.slotName },
          { k: "Dates", v: `${c.startDate} → ${c.endDate}` },
          { k: "Total", v: money(c.totalAmount), strong: true },
          { k: "Payment", v: c.paymentStatus === "PAID" ? "Payment done" : c.paymentStatus.replace("_", " "), done: c.paymentStatus === "PAID" },
        ].map((x) => (
          <div key={x.k} className="min-w-0 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{x.k}</p>
            <p className={`mt-0.5 truncate ${x.strong ? "text-sm font-bold text-[#4B0082]" : `text-xs font-semibold ${x.done ? "text-green-700" : "text-gray-900"}`}`} title={x.v}>{x.v}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex gap-4 border-b border-gray-200 px-4" role="tablist">
        {([["details", "Details"], ["payment", "Payment"], ["history", `History (${c.events?.length ?? 0})`]] as const).map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`-mb-px border-b-2 pb-2 text-xs font-semibold ${tab === key ? "border-[#4B0082] text-[#4B0082]" : "border-transparent text-gray-500 hover:text-gray-800"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-[10rem] px-4 py-3">
        {tab === "details" && (
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">Ad content</h3>
              <dl className="divide-y divide-gray-100 rounded-lg border border-gray-100 text-xs">
                <Row label="Title" value={c.title} />
                {c.subtitle && <Row label="Subtitle" value={c.subtitle} />}
                {c.badgeText && <Row label="Badge" value={c.badgeText} />}
                <Row label="Button" value={c.buttonText || "-"} />
                <Row label="Opens" value={c.productId ? `Product ${c.productId}` : c.linkUrl || "-"} />
              </dl>
            </div>
            <div>
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">Price</h3>
              <dl className="divide-y divide-gray-100 rounded-lg border border-gray-100 text-xs">
                <Row label="Price per day" value={money(c.pricePerDay)} />
                <Row label={`Amount (${c.days} days)`} value={money(c.amount)} />
                <Row label={`GST ${c.gstPercent}%`} value={money(c.gstAmount)} />
                <Row label="Total" value={<b>{money(c.totalAmount)}</b>} />
              </dl>
              {c.holdExpiresAt && <p className="mt-2 text-xs text-gray-500">Slot held until {when(c.holdExpiresAt)}</p>}
            </div>
          </div>
        )}

        {tab === "payment" && (
          paid ? (
            <dl className="divide-y divide-gray-100 rounded-lg border border-gray-100 text-xs">
              <Row label="Status" value={c.paymentStatus.replace("_", " ")} />
              {c.paymentMethod && <Row label="Method" value={c.paymentMethod} />}
              {c.paymentReference && <Row label="Reference" value={c.paymentReference} />}
              {c.paidAmount != null && <Row label="Amount received" value={money(c.paidAmount)} />}
              {c.paidAt && <Row label="Paid on" value={when(c.paidAt)} />}
              {c.refundAmount != null && c.refundAmount > 0 && (
                <Row label="Refund" value={`${money(c.refundAmount)} ${c.refundSettledAt ? `(paid, ref ${c.refundReference ?? "-"})` : "(due)"}`} />
              )}
            </dl>
          ) : (
            <p className="text-xs text-gray-500">No payment recorded yet. After you approve the request the seller pays offline, then use Record payment.</p>
          )
        )}

        {tab === "history" && (
          <ol className="max-h-56 space-y-1.5 overflow-y-auto border-l-2 border-purple-100 pl-3">
            {c.events?.map((e, i) => (
              <li key={i} className="text-[11px] leading-4 text-gray-600">
                <span className="font-semibold text-gray-800">{e.fromStatus ? `${e.fromStatus} → ` : ""}{e.toStatus ?? "-"}</span>
                {e.note ? ` · ${e.note}` : ""}
                <div className="text-[10px] text-gray-400">{when(e.at)} · {e.actor} ({e.actorType})</div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="rounded-b-3xl border-t border-gray-200 bg-gray-50 px-4 py-3">{actions}</div>
    </div>
  );
}

type PanelProps = { notify: Notify; fail: Fail };

/** Shared by the Requests and Payments tabs: opens one campaign in a popup and runs the admin actions on it. */
function useCampaignWorkbench(notify: Notify, fail: Fail, load: () => Promise<void>) {
  const [open, setOpen] = useState<AdCampaign | null>(null);
  const [busy, setBusy] = useState(false);
  const show = useCallback(async (id: number) => {
    try { setOpen(await getCampaign(id)); } catch (e) { fail(e, "Could not open request"); }
  }, [fail]);

  /** Runs one workflow action, then refreshes both the list and the open request. */
  const act = async (c: AdCampaign, action: Parameters<typeof campaignAction>[1], body: Record<string, unknown> | undefined, done: string) => {
    setBusy(true);
    try {
      setOpen(await campaignAction(c.id, action, body));
      notify("ok", done);
      await load();
      return true;
    } catch (e) {
      fail(e, "Action failed");
      return false;
    } finally {
      setBusy(false);
    }
  };

  type Dlg = { kind: "changes" | "reject" | "payment" | "pause" | "takedown" | "refund" | "edit"; c: AdCampaign };
  const [dlg, setDlg] = useState<Dlg | null>(null);

  const dialogFor = (d: Dlg) => {
    const { c } = d;
    const done = (action: Parameters<typeof campaignAction>[1], body: Record<string, unknown>, msg: string) => async () => {
      // Keep the form open when the server refuses (wrong amount, duplicate reference...) so nothing has to be retyped.
      if (await act(c, action, body, msg)) setDlg(null);
    };
    switch (d.kind) {
      case "changes":
        return { title: "Request changes", intro: "The seller will see this message and can edit and resubmit the request.", submitLabel: "Send to seller", danger: false,
          fields: [{ name: "reason", label: "What should the seller change?", type: "textarea" as const, required: true }],
          run: (v: Record<string, string>) => done("request-changes", { reason: v.reason }, "Sent back to the seller")() };
      case "reject":
        return { title: "Reject request", intro: "The seller will see this reason. A rejected request cannot be edited again.", submitLabel: "Reject request", danger: true,
          fields: [{ name: "reason", label: "Reason (shown to the seller)", type: "textarea" as const, required: true }],
          run: (v: Record<string, string>) => done("reject", { reason: v.reason }, "Rejected")() };
      case "pause":
        return { title: "Pause ad", intro: "The ad stops showing on the storefront until you resume it. The booked days are not extended.", submitLabel: "Pause ad", danger: false,
          fields: [{ name: "reason", label: "Reason", type: "textarea" as const, required: true }],
          run: (v: Record<string, string>) => done("pause", { reason: v.reason }, "Paused")() };
      case "payment":
        return { title: "Record payment",
          intro: <>Record the offline payment received from <b>{c.sellerName}</b>. The amount must equal the total of <b>{money(c.totalAmount)}</b>. The ad is scheduled once it is saved.</>,
          submitLabel: "Save payment", danger: false,
          fields: [
            { name: "method", label: "Payment method", type: "select" as const, options: ["UPI", "NEFT", "RTGS", "IMPS", "Cheque", "Cash", "Other"] },
            { name: "reference", label: "Reference / UTR number", required: true, placeholder: "e.g. 4123 5566 7788", help: "Must be unique. The same reference cannot be used for two ads." },
            { name: "amount", label: "Amount received (₹)", type: "number" as const, required: true, value: String(c.totalAmount) },
          ],
          run: (v: Record<string, string>) => done("payment", { method: v.method, reference: v.reference, amount: Number(v.amount) }, "Payment recorded. The ad is scheduled.")() };
      case "edit":
        return { title: "Edit ad", intro: "Correct the ad's text, image or link. The booked slot, dates and price stay exactly as paid. The change shows on the storefront within about 30 seconds.", submitLabel: "Save changes", danger: false,
          fields: [
            { name: "title", label: "Title", required: true, value: c.title },
            { name: "subtitle", label: "Subtitle", value: c.subtitle ?? "" },
            { name: "badgeText", label: "Badge", value: c.badgeText ?? "" },
            { name: "buttonText", label: "Button text", value: c.buttonText ?? "" },
            { name: "altText", label: "Image description", value: c.altText ?? "" },
            { name: "imageUrl", label: "Image URL", required: true, value: c.imageUrl, help: "Must be the seller's own uploaded image or one uploaded by an admin." },
            { name: "productId", label: "Product ID the ad opens", value: c.productId ?? "" },
            { name: "linkUrl", label: "Or link URL (used when no product)", value: c.linkUrl ?? "" },
            { name: "reason", label: "Reason for the edit (kept in the history)", type: "textarea" as const, required: true },
          ],
          run: (v: Record<string, string>) => done("creative", { ...v, productId: v.productId || null, linkUrl: v.linkUrl || null, openInNewTab: false, version: c.version }, "Ad updated")() };
      case "takedown":
        return { title: "Delete ad", intro: "The ad is removed from the storefront immediately and the request is closed. The seller is refunded for the unused days. This cannot be undone.", submitLabel: "Delete ad", danger: true,
          fields: [
            { name: "reason", label: "Reason", type: "textarea" as const, required: true },
            { name: "refund", label: "Refund amount (₹), optional", type: "number" as const, help: "Leave empty to refund the unused days automatically (pro-rata, including GST)." },
          ],
          run: (v: Record<string, string>) => done("takedown", { reason: v.reason, refundAmount: v.refund ? Number(v.refund) : null }, "Taken down")() };
      case "refund":
        return { title: "Mark refund as paid", intro: <>Confirm that you paid the refund of <b>{money(c.refundAmount)}</b> to the seller.</>, submitLabel: "Mark as paid", danger: false,
          fields: [{ name: "reference", label: "Refund reference / UTR", required: true }],
          run: (v: Record<string, string>) => done("refund-settled", { reference: v.reference }, "Refund marked as paid")() };
    }
  };
  const dialog = dlg ? dialogFor(dlg) : null;

  const actions = (c: AdCampaign) => (
    <div className="flex flex-wrap gap-2">
      {c.status === "SUBMITTED" && (
        <>
          <button className={btnPrimary} disabled={busy} onClick={() => void act(c, "approve", { note: null }, "Approved. The slot is held until the seller pays.")}>Approve</button>
          <button className={btn} disabled={busy} onClick={() => setDlg({ kind: "changes", c })}>Request changes</button>
        </>
      )}
      {(c.status === "SUBMITTED" || c.status === "APPROVED") && (
        <button className={btnDanger} disabled={busy} onClick={() => setDlg({ kind: "reject", c })}>Reject</button>
      )}
      {c.status === "APPROVED" && (
        <button className={btnPrimary} disabled={busy} onClick={() => setDlg({ kind: "payment", c })}>Record payment</button>
      )}
      {(c.status === "SCHEDULED" || c.status === "LIVE") && (
        <button className={`${btn} ${btnIcon}`} disabled={busy} onClick={() => setDlg({ kind: "pause", c })}><IconPause />Pause</button>
      )}
      {c.status === "PAUSED" && <button className={btn} disabled={busy} onClick={() => void act(c, "resume", undefined, "Resumed")}>Resume</button>}
      {["APPROVED", "SCHEDULED", "LIVE", "PAUSED"].includes(c.status) && (
        <button className={`${btn} ${btnIcon}`} disabled={busy} onClick={() => setDlg({ kind: "edit", c })}><IconEdit />Edit</button>
      )}
      {["SCHEDULED", "LIVE", "PAUSED"].includes(c.status) && (
        <button className={`${btnDanger} ${btnIcon}`} disabled={busy} onClick={() => setDlg({ kind: "takedown", c })}><IconDelete />Delete</button>
      )}
      {c.refundAmount != null && c.refundAmount > 0 && !c.refundSettledAt && (
        <button className={btnPrimary} disabled={busy} onClick={() => setDlg({ kind: "refund", c })}>Mark refund as paid</button>
      )}
    </div>
  );

  const popup = (
    <>
      {open && (
        <Modal onClose={() => { if (!dlg) setOpen(null); }} compact>
          <RequestDetail key={open.id} c={open} actions={actions(open)} />
        </Modal>
      )}
      {dlg && dialog && (
        <ActionDialog title={dialog.title} intro={dialog.intro} fields={dialog.fields} submitLabel={dialog.submitLabel} danger={dialog.danger} busy={busy}
          onSubmit={(v) => void dialog.run(v)} onCancel={() => setDlg(null)} />
      )}
    </>
  );
  return { show, popup };
}

// ------------------------------------------------------------------ requests

function Requests({ notify, fail }: PanelProps) {
  const [status, setStatus] = useState("SUBMITTED");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResult<AdCampaign> | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await searchCampaigns({ status: status === "ALL" ? undefined : status, q: q.trim() || undefined, page, size: 10 }));
    } catch (e) {
      fail(e, "Could not load requests");
    }
  }, [status, q, page, fail]);
  useEffect(() => { void load(); }, [load]);
  const { show, popup } = useCampaignWorkbench(notify, fail, load);

  // Opened from the Ad Cards page: /components/AdCampaigns?open=<id>
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("open"));
    if (Number.isFinite(id) && id > 0) {
      void show(id);
    }
  }, [show]);

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center gap-3`}>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} className="rounded-xl border border-purple-200 px-3 py-2 text-sm" aria-label="Status filter">
          {["SUBMITTED", "APPROVED", "SCHEDULED", "LIVE", "PAUSED", "CHANGES_REQUESTED", "EXPIRED", "REJECTED", "CANCELLED", "ALL"].map((s) => <option key={s} value={s}>{s === "ALL" ? "All statuses" : s.replace("_", " ")}</option>)}
        </select>
        <div className="ml-auto w-full sm:w-80">
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search title, seller name or id" aria-label="Search requests" className={input} />
        </div>
      </div>
      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full text-left text-sm">
          <thead className="bg-purple-50 text-xs uppercase text-[#4B0082]">
            <tr><th className="px-4 py-3">Ad</th><th className="px-4 py-3">Seller</th><th className="px-4 py-3">Slot / dates</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data?.content.map((c) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-4 py-3"><div className="flex items-center gap-3"><img src={resolveImage(c.imageUrl)} alt="" className="h-10 w-16 rounded object-cover bg-gray-100" /><span className="font-semibold">{c.title}</span></div></td>
                <td className="px-4 py-3">{c.sellerName}<p className="text-xs text-gray-400">{c.sellerId}</p></td>
                <td className="px-4 py-3 text-xs text-gray-600">{c.slotName}<p>{c.startDate} → {c.endDate} ({c.days}d)</p></td>
                <td className="px-4 py-3 text-right">{money(c.totalAmount)}{c.paymentStatus === "PAID"
                  ? <p className="mt-1"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${PAYMENT_STYLE.PAID}`}>Payment done</span></p>
                  : <p className="text-[10px] text-gray-400">{c.paymentStatus}</p>}</td>
                <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                <td className="px-4 py-3 text-right"><button className={btn} onClick={() => void show(c.id)}>Open</button></td>
              </tr>
            ))}
            {data && data.content.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">Nothing here.</td></tr>}
          </tbody>
        </table>
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-600">
            <span>{data.total} requests</span>
            <div className="flex gap-2">
              <button className={btn} disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button>
              <span className="self-center">Page {page + 1} of {data.totalPages}</span>
              <button className={btn} disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>

      {popup}
    </div>
  );
}

// ------------------------------------------------------------------ payments

const PAYMENT_FILTERS: [string, string][] = [["PAID", "Paid"], ["PARTIALLY_REFUNDED", "Partly refunded"], ["REFUNDED", "Refunded"]];
const PAYMENT_STYLE: Record<string, string> = {
  PAID: "bg-green-100 text-green-700",
  PARTIALLY_REFUNDED: "bg-amber-100 text-amber-700",
  REFUNDED: "bg-gray-200 text-gray-600",
};

/** Every ad a seller has paid for, with the payment details and any refund. Opening a row shows the full request. */
function Payments({ notify, fail }: PanelProps) {
  const [paymentStatus, setPaymentStatus] = useState("PAID");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResult<AdCampaign> | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await searchCampaigns({ paymentStatus, q: q.trim() || undefined, page, size: 10 }));
    } catch (e) {
      fail(e, "Could not load payments");
    }
  }, [paymentStatus, q, page, fail]);
  useEffect(() => { void load(); }, [load]);
  const { show, popup } = useCampaignWorkbench(notify, fail, load);

  return (
    <div className="space-y-3">
      <div className={`${card} flex flex-wrap items-center gap-3 !p-3`}>
        <div className="flex rounded-xl border border-purple-200 p-0.5" role="group" aria-label="Payment status">
          {PAYMENT_FILTERS.map(([key, text]) => (
            <button key={key} type="button" onClick={() => { setPaymentStatus(key); setPage(0); }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${paymentStatus === key ? "bg-[#4B0082] text-white" : "text-[#4B0082] hover:bg-purple-50"}`}>
              {text}
            </button>
          ))}
        </div>
        <div className="ml-auto w-full sm:w-80">
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search title, seller name or id" aria-label="Search payments" className={`${input} !py-1.5 !text-xs`} />
        </div>
      </div>
      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="bg-purple-50 text-[10px] uppercase tracking-wide text-[#4B0082]">
            <tr>
              <th className="px-3 py-2">Paid on</th><th className="px-3 py-2">Seller</th><th className="px-3 py-2">Ad</th>
              <th className="px-3 py-2">Method / reference</th><th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Payment</th><th className="px-3 py-2">Ad status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data?.content.map((c) => (
              <tr key={c.id} tabIndex={0} role="button" title="Click to view details"
                onClick={() => void show(c.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void show(c.id); } }}
                className="cursor-pointer hover:bg-purple-50/40 focus:bg-purple-50/60 focus:outline-none">
                <td className="whitespace-nowrap px-3 py-2 text-[11px] text-gray-600">{when(c.paidAt)}</td>
                <td className="px-3 py-2"><p className="font-medium text-gray-900">{c.sellerName}</p><p className="text-[10px] text-gray-400">{c.sellerId}</p></td>
                <td className="px-3 py-2"><p className="font-medium text-gray-900">{c.title}</p><p className="text-[10px] text-gray-500">{c.slotName} · {c.startDate} → {c.endDate}</p></td>
                <td className="px-3 py-2"><p>{c.paymentMethod ?? "-"}</p><p className="text-[10px] text-gray-500">{c.paymentReference ?? ""}</p></td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <p className="font-semibold text-gray-900">{money(c.paidAmount ?? c.totalAmount)}</p>
                  {c.refundAmount != null && c.refundAmount > 0 && (
                    <p className="text-[10px] text-amber-700">Refund {money(c.refundAmount)} {c.refundSettledAt ? "(paid)" : "(due)"}</p>
                  )}
                </td>
                <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${PAYMENT_STYLE[c.paymentStatus] ?? ""}`}>{c.paymentStatus.replace("_", " ")}</span></td>
                <td className="px-3 py-2"><StatusBadge status={c.status} /></td>
              </tr>
            ))}
            {data && data.content.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-xs text-gray-500">No payments here yet.</td></tr>}
          </tbody>
        </table>
        {data && data.totalPages > 1 && (
          <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3 text-xs">
            <button className={btn} disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button>
            <span className="self-center">Page {page + 1} of {data.totalPages}</span>
            <button className={btn} disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </div>
      {popup}
    </div>
  );
}

// ------------------------------------------------------------------ slots

const EMPTY_SLOT: AdSlotInput = { code: "", name: "", description: "", tier: "PREMIUM", position: 1, pricePerDay: 0, minDays: 1, maxDays: 30, capacity: 1, active: false };

function Slots({ notify, fail }: PanelProps) {
  const [slots, setSlots] = useState<AdSlot[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<AdSlotInput>(EMPTY_SLOT);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { setSlots(await listSlots()); } catch (e) { fail(e, "Could not load slots"); }
  }, [fail]);
  useEffect(() => { void load(); }, [load]);

  const set = <K extends keyof AdSlotInput>(k: K, v: AdSlotInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    try {
      if (editing === "new") await createSlot(form);
      else if (editing !== null) await updateSlot(editing, form);
      notify("ok", "Slot saved");
      setEditing(null);
      await load();
    } catch (e) { fail(e, "Could not save slot"); } finally { setSaving(false); }
  };

  const edit = (s: AdSlot) => {
    setForm({ code: s.code, name: s.name, description: s.description ?? "", tier: s.tier, position: s.position, pricePerDay: s.pricePerDay, minDays: s.minDays, maxDays: s.maxDays, capacity: s.capacity, active: s.active, version: s.version });
    setEditing(s.id);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button className={btnPrimary} onClick={() => { setForm(EMPTY_SLOT); setEditing("new"); }}>New slot</button></div>
      {editing !== null && (
        <Modal onClose={() => setEditing(null)}>
        <form onSubmit={save} className="grid gap-4 pr-8 sm:grid-cols-2">
          <h2 className="text-lg font-bold text-[#4B0082] sm:col-span-2">{editing === "new" ? "New slot" : "Edit slot"}</h2>
          <div><label className={lbl}>Code</label><input className={input} required value={form.code} onChange={(e) => set("code", e.target.value)} /></div>
          <div><label className={lbl}>Name</label><input className={input} required value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Description</label><input className={input} value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} /></div>
          <div><label className={lbl}>Tier</label><select className={input} value={form.tier} onChange={(e) => set("tier", e.target.value as AdSlotInput["tier"])}><option>PREMIUM</option><option>STANDARD</option></select></div>
          <div><label className={lbl}>Position in the strip (1 = first)</label><input type="number" min={0} className={input} value={form.position} onChange={(e) => set("position", Number(e.target.value))} /></div>
          <div><label className={lbl}>Price per day (₹, before GST)</label><input type="number" min={0} step="0.01" className={input} value={form.pricePerDay} onChange={(e) => set("pricePerDay", Number(e.target.value))} /></div>
          <div><label className={lbl}>Capacity (ads at once)</label><input type="number" min={1} className={input} value={form.capacity} onChange={(e) => set("capacity", Number(e.target.value))} /></div>
          <div><label className={lbl}>Min days</label><input type="number" min={1} className={input} value={form.minDays} onChange={(e) => set("minDays", Number(e.target.value))} /></div>
          <div><label className={lbl}>Max days</label><input type="number" min={1} className={input} value={form.maxDays} onChange={(e) => set("maxDays", Number(e.target.value))} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} /> Open for booking</label>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button><button className={btnPrimary} disabled={saving}>{saving ? "Saving..." : "Save"}</button></div>
        </form>
        </Modal>
      )}
      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full text-left text-sm">
          <thead className="bg-purple-50 text-xs uppercase text-[#4B0082]"><tr><th className="px-4 py-3">Slot</th><th className="px-4 py-3">Tier</th><th className="px-4 py-3">Position</th><th className="px-4 py-3 text-right">₹/day</th><th className="px-4 py-3">Days</th><th className="px-4 py-3">Capacity</th><th className="px-4 py-3">Open</th><th /></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {slots.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-semibold">{s.name}<p className="text-xs font-normal text-gray-400">{s.code}</p></td>
                <td className="px-4 py-3">{s.tier}</td><td className="px-4 py-3">{s.position}</td>
                <td className="px-4 py-3 text-right">{money(s.pricePerDay)}</td><td className="px-4 py-3">{s.minDays}–{s.maxDays}</td><td className="px-4 py-3">{s.capacity}</td>
                <td className="px-4 py-3">{s.active ? "Yes" : "No"}</td>
                <td className="px-4 py-3 text-right"><button className={btn} onClick={() => edit(s)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ calendar

function Calendar({ fail }: { fail: Fail }) {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(plusDays(29));
  const [rows, setRows] = useState<AdCalendarRow[]>([]);
  const load = useCallback(async () => {
    try { setRows(await getCalendar(from, to)); } catch (e) { fail(e, "Could not load calendar"); }
  }, [from, to, fail]);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-end gap-3`}>
        <div><label className={lbl}>From</label><input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className={lbl}>To</label><input type="date" className={input} value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {rows.map((r) => (
        <div key={r.slot.id} className={card}>
          <h3 className="font-bold text-[#4B0082]">{r.slot.name} <span className="text-xs font-normal text-gray-500">peak {r.peakUsage} of {r.slot.capacity} booked</span></h3>
          {r.bookings.length === 0 ? <p className="mt-2 text-sm text-gray-500">Free for the whole range.</p> : (
            <ul className="mt-2 space-y-1 text-sm">
              {r.bookings.map((b) => <li key={b.campaignId}>{b.startDate} → {b.endDate} · {b.sellerName} · {b.title} · <StatusBadge status={b.status} /></li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ reports

function Reports({ fail }: { fail: Fail }) {
  const [from, setFrom] = useState(plusDays(-29));
  const [to, setTo] = useState(today());
  const [r, setR] = useState<AdReport | null>(null);
  const load = useCallback(async () => {
    try { setR(await getReport(from, to)); } catch (e) { fail(e, "Could not load report"); }
  }, [from, to, fail]);
  useEffect(() => { void load(); }, [load]);
  const tile = (label: string, value: string | number, hint?: string) => (
    <div key={label} className="rounded-2xl bg-white px-5 py-4 shadow-[0_6px_24px_rgba(0,0,0,0.06)]">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#2D0066]">{value}</p>
      {hint && <p className="text-[11px] text-gray-400">{hint}</p>}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-end gap-3`}>
        <div><label className={lbl}>From</label><input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className={lbl}>To</label><input type="date" className={input} value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <button className={`${btn} ml-auto`} onClick={() => void downloadCampaignsCsv(from, to).catch((e) => fail(e, "Export failed"))}>Download campaigns CSV</button>
      </div>
      {r && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {tile("Revenue (net)", money(r.money.revenueNet), "after refunds, before GST")}
            {tile("GST collected", money(r.money.gstCollected))}
            {tile("Refunds due", money(r.money.refundsDue), `${money(r.money.refundsSettled)} already paid`)}
            {tile("Paid campaigns", r.money.paidCampaigns)}
            {tile("Awaiting review", r.attention.awaitingReview)}
            {tile("Awaiting payment", r.attention.awaitingPayment)}
            {tile("Ending in 7 days", r.attention.expiringIn7Days)}
            {tile("Refunds to pay", r.attention.refundsToSettle)}
            {tile("Live", r.inventory.liveCampaigns)}
            {tile("Scheduled", r.inventory.scheduledCampaigns)}
            {tile("Slot fill rate", `${r.inventory.fillRatePercent}%`)}
            {tile("Click-through", r.performance.ctrPercent == null ? "-" : `${r.performance.ctrPercent}%`, `${r.performance.clicks} clicks / ${r.performance.impressions} views`)}
          </div>
          <div className={`${card} overflow-x-auto p-0`}>
            <table className="w-full text-left text-sm">
              <thead className="bg-purple-50 text-xs uppercase text-[#4B0082]"><tr><th className="px-4 py-3">Slot</th><th className="px-4 py-3">Booked / available slot-days</th><th className="px-4 py-3">Fill</th><th className="px-4 py-3 text-right">Revenue (net)</th></tr></thead>
              <tbody className="divide-y divide-gray-100">{r.slots.map((s) => <tr key={s.code}><td className="px-4 py-3">{s.name}</td><td className="px-4 py-3">{s.bookedSlotDays} / {s.availableSlotDays}</td><td className="px-4 py-3">{s.fillRatePercent}%</td><td className="px-4 py-3 text-right">{money(s.revenueNet)}</td></tr>)}</tbody>
            </table>
          </div>
          <div className={`${card} overflow-x-auto p-0`}>
            <table className="w-full text-left text-sm">
              <thead className="bg-purple-50 text-xs uppercase text-[#4B0082]"><tr><th className="px-4 py-3">Top sellers</th><th className="px-4 py-3">Campaigns</th><th className="px-4 py-3 text-right">Paid (incl. GST)</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {r.topSellers.map((s) => <tr key={s.sellerId}><td className="px-4 py-3">{s.sellerName}<p className="text-xs text-gray-400">{s.sellerId}</p></td><td className="px-4 py-3">{s.campaigns}</td><td className="px-4 py-3 text-right">{money(s.grossPaid)}</td></tr>)}
                {r.topSellers.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-center text-gray-500">No payments in this range.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ settings & blocked sellers

const SETTING_LABELS: Record<string, string> = {
  ads_enabled: "Ads switched on (false = kill switch, hides every ad)",
  hold_hours: "Hours a slot is held for payment after approval",
  gst_percent: "GST % added to ad prices",
  max_live_ads: "Most ads shown at once",
  min_lead_days: "Earliest start (days from today)",
  max_advance_days: "Furthest start (days from today)",
  blocked_keywords: "Blocked words in ad text (comma separated)",
};

function SettingsPanel({ notify, fail }: PanelProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [blocked, setBlocked] = useState<BlockedSeller[]>([]);
  const [sellerId, setSellerId] = useState("");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try { setValues(await getSettings()); setBlocked(await listBlockedSellers()); } catch (e) { fail(e, "Could not load settings"); }
  }, [fail]);
  useEffect(() => { void load(); }, [load]);

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    try { setValues(await saveSettings(values)); notify("ok", "Settings saved"); } catch (e) { fail(e, "Could not save settings"); }
  };
  const block = async (ev: React.FormEvent) => {
    ev.preventDefault();
    try { await blockSeller(sellerId.trim(), reason.trim()); setSellerId(""); setReason(""); notify("ok", "Seller blocked; their running ads were paused"); await load(); } catch (e) { fail(e, "Could not block seller"); }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={save} className={`${card} space-y-3`}>
        <h2 className="text-lg font-bold text-[#4B0082]">Ad settings</h2>
        {Object.keys(SETTING_LABELS).map((k) => (
          <div key={k}><label className={lbl}>{SETTING_LABELS[k]}</label><input className={input} value={values[k] ?? ""} onChange={(e) => setValues({ ...values, [k]: e.target.value })} /></div>
        ))}
        <button className={btnPrimary}>Save settings</button>
      </form>
      <div className={`${card} space-y-4`}>
        <h2 className="text-lg font-bold text-[#4B0082]">Sellers blocked from advertising</h2>
        <form onSubmit={block} className="space-y-2">
          <input className={input} required placeholder="Seller ID" value={sellerId} onChange={(e) => setSellerId(e.target.value)} />
          <input className={input} required placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className={btnDanger}>Block seller</button>
        </form>
        <ul className="divide-y divide-gray-100 text-sm">
          {blocked.map((b) => (
            <li key={b.sellerId} className="flex items-center justify-between py-2"><span>{b.sellerId}<span className="block text-xs text-gray-500">{b.reason} · {b.blockedBy}</span></span><button className={btn} onClick={() => void unblockSeller(b.sellerId).then(load).catch((e) => fail(e, "Could not unblock"))}>Unblock</button></li>
          ))}
          {blocked.length === 0 && <li className="py-2 text-gray-500">No blocked sellers.</li>}
        </ul>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ audit

function Audit({ fail }: { fail: Fail }) {
  const [page, setPage] = useState(0);
  const [type, setType] = useState("");
  const [data, setData] = useState<PageResult<AuditEntry> | null>(null);
  const load = useCallback(async () => {
    try { setData(await getAudit(page, type)); } catch (e) { fail(e, "Could not load audit log"); }
  }, [page, type, fail]);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="space-y-4">
      <div className={card}>
        <select value={type} onChange={(e) => { setType(e.target.value); setPage(0); }} className="rounded-xl border border-purple-200 px-3 py-2 text-sm" aria-label="Entity type">
          <option value="">Everything</option><option value="CAMPAIGN">Campaigns</option><option value="BANNER">Cards</option><option value="SLOT">Slots</option><option value="SETTING">Settings</option><option value="SELLER_BLOCK">Blocked sellers</option>
        </select>
      </div>
      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full text-left text-sm">
          <thead className="bg-purple-50 text-xs uppercase text-[#4B0082]"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Who</th><th className="px-4 py-3">What</th><th className="px-4 py-3">Detail</th></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {data?.content.map((a) => <tr key={a.auditId}><td className="px-4 py-2 text-xs">{when(a.createdAt)}</td><td className="px-4 py-2">{a.actor}</td><td className="px-4 py-2">{a.action} {a.entityType} {a.entityId}</td><td className="px-4 py-2 text-xs text-gray-600">{a.summary}</td></tr>)}
          </tbody>
        </table>
        {data && data.totalPages > 1 && (
          <div className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3 text-xs">
            <button className={btn} disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button>
            <span className="self-center">Page {page + 1} of {data.totalPages}</span>
            <button className={btn} disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </div>
    </div>
  );
}
