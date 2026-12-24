"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import TopHeader from "@/app/components/TopHeader";
import Sidebar from "@/app/components/Sidebar";
import BannerAdsSwitch from "@/app/components/BannerAdsSwitch";
import Modal from "@/app/components/AdModal";
import {
  AdBanner,
  AdBannerInput,
  STOREFRONT_URL,
  adErrorMessage,
  createAd,
  deleteAd,
  listAds,
  toLocalInput,
  resolveImage,
  setAdActive,
  updateAd,
  uploadAdImage,
  reorderAds,
  getCampaign,
  campaignAction,
  type AdCampaign,
} from "@/app/lib/adsApi";

const EMPTY_FORM: AdBannerInput = {
  title: "",
  subtitle: "",
  badgeText: "",
  buttonText: "Shop now",
  imageUrl: "",
  altText: "",
  linkUrl: "",
  productId: "",
  openInNewTab: false,
  displayOrder: 0,
  active: true,
  startAt: null,
  endAt: null,
};

const toForm = (ad: AdBanner): AdBannerInput => ({
  title: ad.title,
  subtitle: ad.subtitle ?? "",
  badgeText: ad.badgeText ?? "",
  buttonText: ad.buttonText ?? "",
  imageUrl: ad.imageUrl,
  altText: ad.altText ?? "",
  linkUrl: ad.linkUrl ?? "",
  productId: ad.productId ?? "",
  openInNewTab: Boolean(ad.openInNewTab),
  displayOrder: ad.displayOrder ?? 0,
  active: ad.active !== false,
  startAt: toLocalInput(ad.startAt),
  endAt: toLocalInput(ad.endAt),
  version: ad.version ?? null,
});

const input =
  "w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#7c3aed] focus:ring-2 focus:ring-purple-100";
const lbl = "mb-1 block text-xs font-semibold text-[#4B0082]";

const money = (n?: number | null) => `₹${(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const whenFull = (s?: string | null) => (s ? new Date(s).toLocaleString() : "-");
const formatWhen = (s: string) => (toLocalInput(s) ?? s).replace("T", " ");

const STATUS_STYLE: Record<string, string> = {
  LIVE: "bg-green-100 text-green-700",
  SCHEDULED: "bg-blue-100 text-blue-700",
  EXPIRED: "bg-gray-200 text-gray-600",
  HIDDEN: "bg-amber-100 text-amber-700",
};

/** Click rate as a percentage with at most 2 decimals (clicks / views), e.g. 16.67%. */
const ctrText = (ad: AdBanner) => {
  const views = ad.impressionCount ?? 0;
  if (!views) return "0%";
  return `${parseFloat((((ad.clickCount ?? 0) / views) * 100).toFixed(2))}%`;
};

const CAMPAIGN_PILL: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-600",
  SUBMITTED: "bg-blue-100 text-blue-700",
  APPROVED: "bg-green-100 text-green-700",
  SCHEDULED: "bg-purple-100 text-[#4B0082]",
  LIVE: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
  CANCELLED: "bg-red-100 text-red-700",
  EXPIRED: "bg-gray-200 text-gray-600",
};

/** Compact filter control: a button showing the current choice that opens a small list. */
function FilterMenu({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const current = options.find(([k]) => k === value)?.[1] ?? "";
  const active = value !== options[0][0];
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-sm transition-colors hover:border-[#7c3aed] ${active ? "border-[#4B0082] bg-purple-50 font-semibold text-[#4B0082]" : "border-purple-200 bg-white text-gray-700"}`}
      >
        <span className="text-gray-500">{label}:</span>
        <span>{current}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${open ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div role="listbox" aria-label={label} className="absolute left-0 top-full z-30 mt-1 min-w-full overflow-hidden rounded-xl border border-purple-100 bg-white py-1 shadow-lg">
          {options.map(([k, text]) => (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={k === value}
              onClick={() => { onChange(k); setOpen(false); }}
              className={`flex w-full items-center justify-between gap-6 whitespace-nowrap px-3 py-2 text-left text-sm hover:bg-purple-50 ${k === value ? "bg-purple-50 font-semibold text-[#4B0082]" : "text-gray-700"}`}
            >
              {text}
              {k === value && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdCardsPage() {
  const router = useRouter();
  const [ads, setAds] = useState<AdBanner[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // Notices fade away on their own: confirmations after 4 seconds, errors after 8.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), message.kind === "ok" ? 4000 : 8000);
    return () => clearTimeout(t);
  }, [message]);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [detailAd, setDetailAd] = useState<AdBanner | null>(null);
  const [detailCampaign, setDetailCampaign] = useState<AdCampaign | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "campaign" | "payment" | "history">("overview");
  useEffect(() => {
    setDetailTab("overview");
    setDetailCampaign(null);
    const id = detailAd?.campaignId;
    if (!id) return;
    let live = true;
    getCampaign(id).then((c) => { if (live) setDetailCampaign(c); }).catch(() => {});
    return () => { live = false; };
  }, [detailAd]);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<AdBannerInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  // A paid seller ad is edited in this same form, but only its creative; dates and price stay as booked.
  const [paid, setPaid] = useState<AdCampaign | null>(null);
  const [reason, setReason] = useState("");
  const [formTab, setFormTab] = useState<"edit" | "payment" | "history">("edit");
  const [deleting, setDeleting] = useState<{ ad: AdBanner; campaign: AdCampaign } | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "live" | "scheduled" | "expired" | "hidden">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "house" | "paid">("all");
  const [scheduleFilter, setScheduleFilter] = useState<"all" | "always" | "dated">("all");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const visible = ads.filter((a) => {
    if (statusFilter !== "all" && (a.displayStatus ?? (a.active === false ? "HIDDEN" : "LIVE")).toLowerCase() !== statusFilter) return false;
    if (typeFilter === "house" && a.campaignId) return false;
    if (typeFilter === "paid" && !a.campaignId) return false;
    if (scheduleFilter === "always" && (a.startAt || a.endAt)) return false;
    if (scheduleFilter === "dated" && !(a.startAt || a.endAt)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [a.title, a.subtitle, a.badgeText, a.linkUrl, a.productId].some((v) => (v ?? "").toLowerCase().includes(q));
  });

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const paged = visible.slice(pageStart, pageStart + pageSize);
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === totalPages || Math.abs(n - currentPage) <= 1,
  );

  const notify = (kind: "ok" | "error", text: string) => setMessage({ kind, text });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setAds(await listAds());
    } catch (error) {
      setMessage({ kind: "error", text: adErrorMessage(error, "Could not load ads") });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = <K extends keyof AdBannerInput>(name: K, value: AdBannerInput[K]) => setForm((f) => ({ ...f, [name]: value }));

  const startNew = () => {
    setForm({ ...EMPTY_FORM, displayOrder: ads.length ? Math.max(...ads.map((a) => a.displayOrder ?? 0)) + 1 : 1 });
    setEditingId("new");
    setMessage(null);
  };
  const startEdit = async (ad: AdBanner) => {
    setMessage(null);
    setPaid(null);
    setReason("");
    setFormTab("edit");
    if (ad.campaignId) {
      try {
        setPaid(await getCampaign(ad.campaignId));
      } catch (error) {
        notify("error", adErrorMessage(error, "Could not open this paid ad"));
        return;
      }
    }
    setForm(toForm(ad));
    setEditingId(ad.id);
  };

  const askDelete = async (ad: AdBanner) => {
    if (!ad.campaignId) return void remove(ad);
    try {
      setDeleteReason("");
      setDeleting({ ad, campaign: await getCampaign(ad.campaignId) });
    } catch (error) {
      notify("error", adErrorMessage(error, "Could not open this paid ad"));
    }
  };

  const confirmDeletePaid = async () => {
    if (!deleting) return;
    if (!deleteReason.trim()) return notify("error", "Enter a reason");
    setSaving(true);
    try {
      await campaignAction(deleting.campaign.id, "takedown", { reason: deleteReason.trim(), refundAmount: null });
      notify("ok", "Ad deleted. The seller's refund for the unused days is now due.");
      setDeleting(null);
      await load();
    } catch (error) {
      notify("error", adErrorMessage(error, "Could not delete"));
    } finally {
      setSaving(false);
    }
  };

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      set("imageUrl", await uploadAdImage(file));
      notify("ok", "Image uploaded");
    } catch (error) {
      notify("error", adErrorMessage(error, "Upload failed"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) return notify("error", "Title is required");
    if (!form.imageUrl.trim()) return notify("error", "Add an image (upload one or paste a URL)");
    if (!form.productId.trim() && !form.linkUrl.trim()) return notify("error", "Enter a product ID or a link URL");
    if (paid && !reason.trim()) {
      return notify("error", "Enter a reason for the change");
    }
    setSaving(true);
    try {
      if (paid) {
        await campaignAction(paid.id, "creative", {
          title: form.title, subtitle: form.subtitle, badgeText: form.badgeText, buttonText: form.buttonText, altText: form.altText,
          imageUrl: form.imageUrl, productId: form.productId.trim() || null, linkUrl: form.linkUrl.trim() || null,
          openInNewTab: form.openInNewTab, reason: reason.trim(), version: paid.version,
        });
        notify("ok", "Paid ad updated");
        setEditingId(null);
        setPaid(null);
        await load();
        return;
      }
      if (editingId === "new") await createAd(form);
      else if (editingId !== null) await updateAd(editingId, form);
      notify("ok", editingId === "new" ? "Card created" : "Card updated");
      setEditingId(null);
      await load();
    } catch (error) {
      notify("error", adErrorMessage(error, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (ad: AdBanner) => {
    try {
      await setAdActive(ad.id, ad.active === false);
      await load();
    } catch (error) {
      notify("error", adErrorMessage(error, "Could not update"));
    }
  };

  const [moving, setMoving] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  const [editingPos, setEditingPos] = useState<number | null>(null);
  // The order always applies to the whole list, so it can only be changed while nothing is filtered out.
  const filtersActive = statusFilter !== "all" || typeFilter !== "all" || scheduleFilter !== "all" || query.trim() !== "";
  const canReorder = !filtersActive;

  /** Moves a card to a 1-based position in the full list. The screen updates at once and rolls back if the save fails. */
  const moveTo = async (ad: AdBanner, position: number) => {
    const from = ads.indexOf(ad);
    const to = Math.max(0, Math.min(ads.length - 1, position - 1));
    if (from < 0 || from === to || moving) return;
    const next = [...ads];
    next.splice(to, 0, next.splice(from, 1)[0]);
    const before = ads;
    setAds(next);
    setMoving(true);
    try {
      setAds(await reorderAds(next.map((a) => a.id)));
      notify("ok", `Moved "${ad.title}" to position ${to + 1}`);
    } catch (error) {
      setAds(before);
      notify("error", adErrorMessage(error, "Could not change the order"));
      await load();
    } finally {
      setMoving(false);
    }
  };

  const remove = async (ad: AdBanner) => {
    if (!window.confirm(`Delete "${ad.title}"? This cannot be undone.`)) return;
    try {
      await deleteAd(ad.id);
      notify("ok", "Card deleted");
      await load();
    } catch (error) {
      notify("error", adErrorMessage(error, "Could not delete"));
    }
  };

  return (
    <div className="flex bg-gray-50 min-h-screen font-sans">
      <Sidebar
        activeCategory="adcards"
        activeType="adcards"
        onSelect={(cat, type) => router.push(`/components/AdminDashboard?category=${cat}&tab=${type}`)}
      />
      <div className="flex-1 ml-64 flex flex-col min-h-screen relative">
        <TopHeader onLogout={() => router.push("/")} />
        <main className="flex-1 bg-[#F7F2FB] px-5 pb-10 pt-10 overflow-y-auto">
          <div className="w-full space-y-6">
            <BannerAdsSwitch current="cards" />
            <div className="bg-white rounded-3xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] px-8 py-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-[#2D0066]">Banner Ads</h1>
                <p className="text-gray-500 text-sm mt-1">
                  Cards scroll across the storefront home page, lowest order first. Changes show within about 30 seconds.
                </p>
              </div>
              {(
                <div className="flex items-center gap-2">
                  <a href={STOREFRONT_URL} target="_blank" rel="noreferrer" className="rounded-xl border border-purple-200 bg-white px-4 py-2 text-sm font-semibold text-[#4B0082] hover:bg-purple-50">
                    View storefront
                  </a>
                  <button onClick={startNew} className="rounded-xl bg-gradient-to-br from-[#6b21a8] to-[#7c3aed] px-4 py-2 text-sm font-semibold text-white shadow">
                    + New card
                  </button>
                </div>
              )}
            </div>

            {message && (
              <div
                role="status"
                className={`rounded-xl px-4 py-2.5 text-sm ${message.kind === "ok" ? "bg-green-50 text-green-800 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"}`}
              >
                {message.text}
              </div>
            )}

            {(
              <>
                {detailAd && (
                  <Modal onClose={() => setDetailAd(null)} compact>
                    <div className="flex items-start gap-3 pr-12">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveImage(detailAd.imageUrl)}
                        alt={detailAd.altText || detailAd.title}
                        onClick={() => setZoomSrc(resolveImage(detailAd.imageUrl))}
                        title="Click to enlarge"
                        style={{ width: 112, height: 72, objectFit: "cover", cursor: "zoom-in", flexShrink: 0 }}
                        className="rounded-xl ring-1 ring-black/5"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold leading-tight text-[#4B0082]" title={detailAd.title}>{detailAd.title}</p>
                        {detailAd.subtitle && <p className="truncate text-xs text-gray-500" title={detailAd.subtitle}>{detailAd.subtitle}</p>}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${detailAd.active !== false ? (STATUS_STYLE[detailAd.displayStatus ?? "LIVE"] ?? "bg-green-100 text-green-700") : STATUS_STYLE.HIDDEN}`}>{detailAd.active !== false ? (detailAd.displayStatus ?? "Active") : "Hidden"}</span>
                          {detailAd.campaignId && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase text-[#4B0082]">Sponsored</span>}
                          {detailAd.badgeText && <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold uppercase text-[#4B0082]">{detailAd.badgeText}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2 text-center" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                      {[["Clicks", String(detailAd.clickCount ?? 0)], ["Views", String(detailAd.impressionCount ?? 0)], ["Click rate", ctrText(detailAd)]].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-purple-50/60 px-2 py-1.5">
                          <p className="text-[10px] uppercase tracking-wide text-purple-400">{k}</p>
                          <p className="text-sm font-bold text-[#4B0082]">{v}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex gap-5 border-b border-gray-200" role="tablist">
                      {([
                        ["overview", "Overview"],
                        ...(detailAd.campaignId ? [["campaign", "Campaign"], ["payment", "Payment"], ["history", `History (${detailCampaign?.events?.length ?? 0})`]] : []),
                      ] as [string, string][]).map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={detailTab === key} onClick={() => setDetailTab(key as typeof detailTab)}
                          className={`-mb-px border-b-2 py-2 text-xs font-semibold ${detailTab === key ? "border-[#4B0082] text-[#4B0082]" : "border-transparent text-gray-500 hover:text-gray-800"}`}>
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="mt-3 text-xs" style={{ minHeight: 200, maxHeight: "42vh", overflowY: "auto" }}>
                      {detailTab !== "overview" && !detailCampaign ? (
                        <p className="py-6 text-center text-gray-400">Loading...</p>
                      ) : detailTab === "history" && detailCampaign ? (
                        detailCampaign.events?.length ? (
                          <ol className="relative" style={{ paddingLeft: 22 }}>
                            <span aria-hidden style={{ position: "absolute", left: 5, top: 8, bottom: 8, width: 2, background: "#e9d5ff" }} />
                            {[...detailCampaign.events].reverse().map((e, i) => {
                              const pill = (t: string) => <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${CAMPAIGN_PILL[t] ?? "bg-gray-100 text-gray-600"}`}>{t.replace("_", " ")}</span>;
                              return (
                                <li key={i} className="relative" style={{ paddingBottom: 10 }}>
                                  <span aria-hidden style={{ position: "absolute", left: -22, top: 10, width: 12, height: 12, borderRadius: 999, background: i === 0 ? "#7c3aed" : "#fff", border: "2px solid #7c3aed" }} />
                                  <div className="rounded-xl border border-gray-100 bg-white px-3 py-2 shadow-sm">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {e.fromStatus && <>{pill(e.fromStatus)}<span className="text-gray-400">→</span></>}
                                      {e.toStatus ? pill(e.toStatus) : <span className="text-gray-400">-</span>}
                                      <span className="ml-auto text-[10px] text-gray-400">{whenFull(e.at)}</span>
                                    </div>
                                    {e.note && <p className="mt-1 break-words text-[11px] leading-4 text-gray-700">{e.note}</p>}
                                    <p className="mt-0.5 text-[10px] text-gray-400">by {e.actor}</p>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        ) : <p className="py-6 text-center text-gray-400">No history yet.</p>
                      ) : (
                        <dl className="grid rounded-xl border border-gray-100" style={{ gridTemplateColumns: "1fr 1fr" }}>
                          {(detailTab === "campaign" && detailCampaign ? [
                            ["Seller", detailCampaign.sellerName],
                            ["Slot", `${detailCampaign.slotName} (${detailCampaign.slotCode})`],
                            ["Booked", `${detailCampaign.startDate} → ${detailCampaign.endDate}`],
                            ["Days", String(detailCampaign.days)],
                            ["Price per day", money(detailCampaign.pricePerDay)],
                            ["Amount", money(detailCampaign.amount)],
                            ["GST", `${detailCampaign.gstPercent}% · ${money(detailCampaign.gstAmount)}`],
                            ["Total", money(detailCampaign.totalAmount)],
                            ["Campaign status", detailCampaign.status.replace("_", " ")],
                            ["Requested on", whenFull(detailCampaign.createdAt)],
                            ["Admin note", detailCampaign.adminNote || "-"],
                            ["Rejection reason", detailCampaign.rejectionReason || "-"],
                          ] : detailTab === "payment" && detailCampaign ? [
                            ["Payment status", detailCampaign.paymentStatus.replace("_", " ")],
                            ["Method", detailCampaign.paymentMethod ?? "-"],
                            ["Reference", detailCampaign.paymentReference ?? "-"],
                            ["Amount received", money(detailCampaign.paidAmount ?? detailCampaign.totalAmount)],
                            ["Total (incl. GST)", money(detailCampaign.totalAmount)],
                            ["Paid on", whenFull(detailCampaign.paidAt)],
                            ["Refund", detailCampaign.refundAmount ? `${money(detailCampaign.refundAmount)} ${detailCampaign.refundSettledAt ? "(paid)" : "(due)"}` : "-"],
                            ["Refund reference", detailCampaign.refundReference ?? "-"],
                          ] : [
                            ["Button text", detailAd.buttonText || "-"],
                            ["Display order", String(detailAd.displayOrder ?? "-")],
                            ["Product ID", detailAd.productId || "-"],
                            ["Link URL", detailAd.linkUrl || detailAd.targetUrl || "-"],
                            ["Opens in new tab", detailAd.openInNewTab ? "Yes" : "No"],
                            ["Image description", detailAd.altText || "-"],
                            ["Show from", detailAd.startAt ? formatWhen(detailAd.startAt) : "Always"],
                            ["Show until", detailAd.endAt ? formatWhen(detailAd.endAt) : "Always"],
                          ]).map(([k, v], i) => (
                            <div key={k} className={`min-w-0 border-gray-100 px-3 py-1.5 ${i > 1 ? "border-t" : ""} ${i % 2 === 1 ? "border-l" : ""}`}>
                              <dt className="text-[10px] uppercase tracking-wide text-gray-400">{k}</dt>
                              <dd className="break-words font-medium text-gray-900">{v}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>

                    <div className="mt-3 flex justify-end gap-2">
                      <button type="button" onClick={() => { const a = detailAd; setDetailAd(null); void startEdit(a); }} className="rounded-xl bg-gradient-to-br from-[#6b21a8] to-[#7c3aed] px-5 py-1.5 text-xs font-semibold text-white">Edit</button>
                      <button type="button" onClick={() => setDetailAd(null)} className="rounded-xl border border-gray-200 bg-white px-4 py-1.5 text-xs text-gray-700 hover:bg-gray-50">Close</button>
                    </div>
                  </Modal>
                )}
                {zoomSrc && (
                  <Modal onClose={() => setZoomSrc(null)} wide z="z-[60]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={zoomSrc} alt="" style={{ maxHeight: "75vh", maxWidth: "100%", width: "auto", objectFit: "contain" }} className="mx-auto rounded-xl" />
                  </Modal>
                )}
                {editingId !== null && (
                  <Modal onClose={() => { setEditingId(null); setPaid(null); }} wide>
                  {paid && (
                    <div className="mb-4">
                      <div className="flex items-center gap-3 pr-10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={resolveImage(form.imageUrl)} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-gray-200 bg-gray-50 object-cover" />
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-bold leading-tight text-[#4B0082]">{paid.title}</h2>
                          <p className="mt-0.5 truncate text-xs text-gray-500">Paid ad from {paid.sellerName}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {[
                          ["Booked", `${paid.startDate} → ${paid.endDate} (${paid.days} days)`],
                          ["Total", money(paid.totalAmount)],
                          ["Payment", paid.paymentStatus.replace("_", " ")],
                          ["Status", paid.status.replace("_", " ")],
                        ].map(([k, v]) => (
                          <span key={k} className="rounded-full bg-purple-50 px-2.5 py-1 text-[11px] text-[#4B0082]">
                            <span className="text-purple-400">{k}</span> <b className="font-semibold">{v}</b>
                          </span>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-gray-500">You can correct the text, image and link. The booked dates and the price cannot be changed.</p>
                      <div className="mt-3 flex gap-5 border-b border-gray-200" role="tablist">
                        {([["edit", "Edit ad"], ["payment", "Payment"], ["history", `History (${paid.events?.length ?? 0})`]] as const).map(([key, label]) => (
                          <button key={key} type="button" role="tab" aria-selected={formTab === key} onClick={() => setFormTab(key)}
                            className={`-mb-px border-b-2 py-2 text-xs font-semibold ${formTab === key ? "border-[#4B0082] text-[#4B0082]" : "border-transparent text-gray-500 hover:text-gray-800"}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {paid && formTab !== "edit" ? (
                    <div className="space-y-3 text-xs">
                      {formTab === "payment" ? (
                        <dl className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                          {[
                            ["Payment status", paid.paymentStatus.replace("_", " ")],
                            ["Method", paid.paymentMethod ?? "-"],
                            ["Reference", paid.paymentReference ?? "-"],
                            ["Amount received", money(paid.paidAmount ?? paid.totalAmount)],
                            ["Total (incl. GST)", money(paid.totalAmount)],
                            ["Paid on", whenFull(paid.paidAt)],
                            ...(paid.refundAmount ? [["Refund", `${money(paid.refundAmount)} ${paid.refundSettledAt ? "(paid)" : "(due)"}`]] : []),
                          ].map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-4 px-3 py-1.5"><dt className="text-gray-500">{k}</dt><dd className="text-right font-medium text-gray-900">{v}</dd></div>
                          ))}
                        </dl>
                      ) : (
                        <ol className="max-h-64 space-y-1.5 overflow-y-auto border-l-2 border-purple-100 pl-3">
                          {paid.events?.map((e, i) => (
                            <li key={i} className="text-[11px] leading-4 text-gray-600">
                              <span className="font-semibold text-gray-800">{e.fromStatus ? `${e.fromStatus} → ` : ""}{e.toStatus ?? "-"}</span>{e.note ? ` · ${e.note}` : ""}
                              <div className="text-[10px] text-gray-400">{whenFull(e.at)} · {e.actor}</div>
                            </li>
                          ))}
                        </ol>
                      )}
                      <div className="flex justify-end border-t border-gray-100 pt-3">
                        <button type="button" onClick={() => setFormTab("edit")} className="rounded-xl border border-gray-200 bg-white px-4 py-1.5 text-xs text-gray-700 hover:bg-gray-50">Back to edit</button>
                      </div>
                    </div>
                  ) : (
                  <form onSubmit={save} className="grid gap-4 text-xs lg:grid-cols-[1fr_280px] [&_input]:!py-1.5 [&_input]:!text-xs [&_textarea]:!py-1.5 [&_textarea]:!text-xs [&_label]:!mb-0.5 [&_label]:!text-[11px]">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {!paid && <h2 className="text-base font-bold text-[#4B0082] sm:col-span-2">{editingId === "new" ? "New card" : "Edit card"}</h2>}
                      <div className="sm:col-span-2">
                        <label htmlFor="ad-title" className={lbl}>Title *</label>
                        <input id="ad-title" maxLength={120} value={form.title} onChange={(e) => set("title", e.target.value)} className={input} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="ad-subtitle" className={lbl}>Subtitle</label>
                        <input id="ad-subtitle" maxLength={255} value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} className={input} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="ad-alt" className={lbl}>Image description (alt text, for accessibility)</label>
                        <input id="ad-alt" maxLength={255} value={form.altText} onChange={(e) => set("altText", e.target.value)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="ad-badge" className={lbl}>Badge (e.g. New, 20% OFF)</label>
                        <input id="ad-badge" maxLength={40} value={form.badgeText} onChange={(e) => set("badgeText", e.target.value)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="ad-button" className={lbl}>Button text</label>
                        <input id="ad-button" maxLength={40} value={form.buttonText} onChange={(e) => set("buttonText", e.target.value)} className={input} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="ad-image" className={lbl}>Image *</label>
                        <div className="flex gap-2">
                          <input id="ad-image" placeholder="Upload, or paste an image URL / site path" value={form.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} className={input} />
                          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => void onUpload(e.target.files?.[0])} />
                          <button type="button" disabled={uploading} onClick={() => fileInput.current?.click()} className="shrink-0 rounded-xl border border-purple-200 bg-white px-4 py-2 text-sm font-semibold text-[#4B0082] hover:bg-purple-50 disabled:opacity-50">
                            {uploading ? "Uploading..." : "Upload"}
                          </button>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">JPG, PNG, WebP or GIF, up to 5 MB. Wide images (about 2:1) look best.</p>
                      </div>
                      <div>
                        <label htmlFor="ad-product" className={lbl}>Product ID (opens that product page)</label>
                        <input id="ad-product" value={form.productId} onChange={(e) => set("productId", e.target.value)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="ad-link" className={lbl}>Or link URL (used when no product ID)</label>
                        <input id="ad-link" placeholder="/search?q=paracetamol or https://..." value={form.linkUrl} onChange={(e) => set("linkUrl", e.target.value)} className={input} />
                      </div>
                      {!paid && (
                        <>
                      <div>
                        <label htmlFor="ad-order" className={lbl}>Display order</label>
                        <input id="ad-order" type="number" value={form.displayOrder} onChange={(e) => set("displayOrder", Number(e.target.value))} className={input} />
                      </div>
                      <div className="flex items-end gap-6 pb-2">
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                          <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} /> Active
                        </label>
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                          <input type="checkbox" checked={form.openInNewTab} onChange={(e) => set("openInNewTab", e.target.checked)} /> Open in new tab
                        </label>
                      </div>
                      <div>
                        <label htmlFor="ad-start" className={lbl}>Show from (optional, leave empty to start now)</label>
                        <input id="ad-start" type="datetime-local" value={form.startAt ?? ""} onChange={(e) => set("startAt", e.target.value || null)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="ad-end" className={lbl}>Show until (optional, leave empty to show always)</label>
                        <input id="ad-end" type="datetime-local" value={form.endAt ?? ""} onChange={(e) => set("endAt", e.target.value || null)} className={input} />
                      </div>
                        </>
                      )}
                      {paid && (
                        <>
                          <div className="flex items-end pb-2">
                            <label className="flex items-center gap-2 text-sm text-gray-700">
                              <input type="checkbox" checked={form.openInNewTab} onChange={(e) => set("openInNewTab", e.target.checked)} /> Open in new tab
                            </label>
                          </div>
                          <div className="sm:col-span-2">
                            <label htmlFor="ad-reason" className={lbl}>Reason for the change * (kept in the history)</label>
                            <textarea id="ad-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
                          </div>
                        </>
                      )}
                      <div className="flex gap-2 sm:col-span-2">
                        <button type="submit" disabled={saving} className="rounded-xl bg-gradient-to-br from-[#6b21a8] to-[#7c3aed] px-5 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                          {saving ? "Saving..." : "Save card"}
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} className="rounded-xl border border-gray-200 bg-white px-4 py-1.5 text-xs text-gray-700 hover:bg-gray-50">
                          Cancel
                        </button>
                      </div>
                    </div>

                    <div className="lg:sticky lg:top-0 lg:self-start" style={{ paddingTop: 44 }}>
                      <p className={lbl}>Preview</p>
                      <div
                        onClick={() => form.imageUrl && setZoomSrc(resolveImage(form.imageUrl))}
                        title={form.imageUrl ? "Click to enlarge" : undefined}
                        className={`relative h-36 w-[280px] overflow-hidden rounded-2xl bg-gradient-to-br from-[#4B0082] to-[#7c3aed] shadow ring-1 ring-black/5 ${form.imageUrl ? "cursor-zoom-in" : ""}`}>
                        {form.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={resolveImage(form.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                        {form.badgeText && (
                          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#4B0082]">{form.badgeText}</span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                          <div className="min-w-0">
                            <p className="truncate text-base font-semibold text-white">{form.title || "Card title"}</p>
                            {form.subtitle && <p className="line-clamp-2 text-xs text-white/85">{form.subtitle}</p>}
                          </div>
                          {form.buttonText && <span className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#4B0082]">{form.buttonText}</span>}
                        </div>
                      </div>
                    </div>
                  </form>
                  )}
                  </Modal>
                )}

                {deleting && (
                  <Modal onClose={() => setDeleting(null)}>
                    <div className="pr-8">
                      <h2 className="text-lg font-bold text-[#4B0082]">Delete paid ad</h2>
                      <p className="mt-2 text-sm text-gray-600">
                        &quot;{deleting.ad.title}&quot; from <b>{deleting.campaign.sellerName}</b> will be removed from the storefront immediately and the request closed.
                        The seller is refunded for the unused days (a refund of {deleting.campaign.paymentStatus === "PAID" ? "the unused part of ₹" + deleting.campaign.totalAmount.toFixed(2) : "nothing, no payment was recorded"}). This cannot be undone.
                      </p>
                      <label htmlFor="del-reason" className={`${lbl} mt-4`}>Reason *</label>
                      <textarea id="del-reason" rows={3} autoFocus value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} className={input} />
                      <div className="mt-5 flex justify-end gap-2 border-t border-gray-100 pt-4">
                        <button type="button" onClick={() => setDeleting(null)} className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                        <button type="button" disabled={saving} onClick={() => void confirmDeletePaid()} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{saving ? "Deleting..." : "Delete ad"}</button>
                      </div>
                    </div>
                  </Modal>
                )}

                {(
                <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    { label: "Total cards", value: ads.length },
                    { label: "Live", value: ads.filter((a) => a.active !== false).length },
                    { label: "Hidden", value: ads.filter((a) => a.active === false).length },
                    { label: "Total clicks", value: ads.reduce((n, a) => n + (a.clickCount ?? 0), 0) },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-2xl bg-white px-5 py-4 shadow-[0_6px_24px_rgba(0,0,0,0.06)]">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{stat.label}</p>
                      <p className="mt-1 text-2xl font-bold text-[#2D0066]">{stat.value}</p>
                    </div>
                  ))}
                </div>

                {loading && ads.length === 0 ? (
                  <p className="rounded-3xl bg-white p-8 text-sm text-gray-500 shadow-[0_10px_40px_rgba(0,0,0,0.08)]">Loading...</p>
                ) : ads.length === 0 ? (
                  <p className="rounded-3xl bg-white p-8 text-sm text-gray-500 shadow-[0_10px_40px_rgba(0,0,0,0.08)]">No cards yet. Click &quot;New card&quot; to add one.</p>
                ) : (
                  <>
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_6px_24px_rgba(0,0,0,0.06)]">
                    <div className="relative min-w-[240px] flex-1">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                      <input
                        type="search"
                        aria-label="Search cards"
                        placeholder="Search title, badge, link or product ID"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                        className={`${input} h-10 pl-9`}
                      />
                    </div>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                    <FilterMenu label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v as typeof statusFilter); setPage(1); }}
                      options={[["all", "All"], ["live", "Live"], ["scheduled", "Scheduled"], ["expired", "Expired"], ["hidden", "Hidden"]]} />
                    <FilterMenu label="Type" value={typeFilter} onChange={(v) => { setTypeFilter(v as typeof typeFilter); setPage(1); }}
                      options={[["all", "All"], ["house", "House cards"], ["paid", "Paid seller ads"]]} />
                    <FilterMenu label="Schedule" value={scheduleFilter} onChange={(v) => { setScheduleFilter(v as typeof scheduleFilter); setPage(1); }}
                      options={[["all", "Any"], ["always", "Always shown"], ["dated", "Date-limited"]]} />
                    {filtersActive && (
                      <button
                        type="button"
                        aria-label="Clear all filters"
                        title="Clear all filters"
                        onClick={() => { setStatusFilter("all"); setTypeFilter("all"); setScheduleFilter("all"); setQuery(""); setPage(1); }}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                      </button>
                    )}
                    </div>
                  </div>

                  {visible.length === 0 ? (
                    <p className="rounded-3xl bg-white p-8 text-sm text-gray-500 shadow-[0_10px_40px_rgba(0,0,0,0.08)]">No cards match the current filters.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl bg-white shadow-[0_6px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/5">
                      <table className="w-full min-w-[860px] text-left text-sm">
                        <thead className="bg-purple-50 text-xs font-semibold uppercase tracking-wide text-[#4B0082]">
                          <tr>
                            <th className="px-4 py-3 w-16">Order</th>
                            <th className="px-4 py-3">Card</th>
                            <th className="px-4 py-3">Schedule</th>
                            <th className="px-4 py-3 text-right">Clicks</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {paged.map((ad) => {
                            const live = ad.active !== false;
                            return (
                              <tr
                                key={ad.id}
                                onClick={(e) => { if (!(e.target as HTMLElement).closest("button,input,a,[draggable=true]")) setDetailAd(ad); }}
                                onDragOver={(e) => { if (dragId !== null && dragId !== ad.id) { e.preventDefault(); setOverId(ad.id); } }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const dragged = ads.find((x) => x.id === dragId);
                                  setDragId(null);
                                  setOverId(null);
                                  if (dragged) void moveTo(dragged, ads.indexOf(ad) + 1);
                                }}
                                className={`cursor-pointer hover:bg-purple-50/40 ${dragId === ad.id ? "opacity-40" : ""} ${overId === ad.id && dragId !== null ? (ads.findIndex((x) => x.id === dragId) > ads.indexOf(ad) ? "shadow-[inset_0_3px_0_0_#7c3aed]" : "shadow-[inset_0_-3px_0_0_#7c3aed]") : ""}`}
                              >
                                <td className="px-4 py-3 font-semibold text-gray-700">
                                  <div className="flex items-center gap-2">
                                    <span
                                      draggable={canReorder && !moving}
                                      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(ad.id)); setDragId(ad.id); }}
                                      onDragEnd={() => { setDragId(null); setOverId(null); }}
                                      title={canReorder ? "Drag to change the position" : "Clear the filter and search to change the order"}
                                      aria-label="Drag to reorder"
                                      className={`select-none text-base leading-none ${canReorder ? "cursor-grab text-[#4B0082] active:cursor-grabbing" : "cursor-not-allowed text-gray-300"}`}
                                    >⠿</span>
                                    {editingPos === ad.id ? (
                                      <input
                                        type="number" min={1} max={ads.length} autoFocus defaultValue={ads.indexOf(ad) + 1}
                                        aria-label="Move to position"
                                        onBlur={() => setEditingPos(null)}
                                        onKeyDown={(e) => {
                                          if (e.key === "Escape") setEditingPos(null);
                                          if (e.key === "Enter") { const n = Number(e.currentTarget.value); setEditingPos(null); if (Number.isFinite(n)) void moveTo(ad, n); }
                                        }}
                                        className="w-14 rounded-md border border-purple-300 px-1 py-0.5 text-sm outline-none focus:ring-2 focus:ring-purple-200"
                                      />
                                    ) : (
                                      <button type="button" disabled={!canReorder || moving} onClick={() => setEditingPos(ad.id)} title={canReorder ? "Click to type a position" : "Clear the filter and search to change the order"} className="rounded px-1 hover:bg-purple-100 disabled:hover:bg-transparent">#{ads.indexOf(ad) + 1}</button>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <div onClick={(e) => { e.stopPropagation(); setZoomSrc(resolveImage(ad.imageUrl)); }} title="Click to enlarge" className={`relative h-14 w-28 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200 ${live ? "" : "grayscale opacity-70"}`}>
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={resolveImage(ad.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-cover" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-gray-900" title={ad.title}>{ad.title}</p>
                                      {ad.subtitle && <p className="truncate text-xs text-gray-500" title={ad.subtitle}>{ad.subtitle}</p>}
                                      <div className="mt-1 flex flex-wrap gap-1.5">
                                        {ad.badgeText && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase text-[#4B0082]">{ad.badgeText}</span>}
                                        {ad.buttonText && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">Button: {ad.buttonText}</span>}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-xs text-gray-500">
                                  {ad.startAt || ad.endAt ? (
                                    <>
                                      {ad.startAt && <p className="whitespace-nowrap">From {formatWhen(ad.startAt)}</p>}
                                      {ad.endAt && <p className="whitespace-nowrap">Until {formatWhen(ad.endAt)}</p>}
                                    </>
                                  ) : (
                                    "Always"
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right text-gray-700"><p className="font-semibold">{ad.clickCount ?? 0}</p><p className="text-[10px] text-gray-400">{ad.impressionCount ?? 0} views{(ad.impressionCount ?? 0) > 0 ? ` · ${ctrText(ad)}` : ""}</p></td>
                                <td className="px-4 py-3">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={live}
                                    aria-label={live ? "Hide card" : "Show card"}
                                    onClick={() => void toggle(ad)}
                                    className="flex items-center gap-2 text-xs font-semibold text-gray-700"
                                  >
                                    <span className={`relative h-5 w-9 rounded-full transition-colors ${live ? "bg-green-500" : "bg-gray-300"}`}>
                                      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${live ? "left-[18px]" : "left-0.5"}`} />
                                    </span>
                                    {live ? "Active" : "Hidden"}
                                  </button>
                                  {ad.displayStatus && ad.displayStatus !== "HIDDEN" && (
                                    <span className="mt-1 flex flex-wrap items-center gap-1">
                                      <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[ad.displayStatus] ?? ""}`}>{ad.displayStatus}</span>
                                      {ad.campaignId && <span className="inline-block whitespace-nowrap rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase text-[#4B0082]">Sponsored</span>}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => void startEdit(ad)} className="rounded-lg border border-purple-200 px-3 py-1.5 text-xs font-semibold text-[#4B0082] hover:bg-purple-50">Edit</button>
                                    <button type="button" onClick={() => void askDelete(ad)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">Delete</button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-xs text-gray-600">
                        <div className="flex items-center gap-3">
                          <span>
                            Showing {pageStart + 1}-{Math.min(pageStart + pageSize, visible.length)} of {visible.length}
                          </span>
                          <label className="flex items-center gap-1.5">
                            Rows per page
                            <select
                              value={pageSize}
                              onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setPage(1);
                              }}
                              className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-xs font-semibold text-[#4B0082] outline-none"
                            >
                              {[5, 10, 20, 50].map((n) => (
                                <option key={n} value={n}>{n}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <nav className="flex items-center gap-1" aria-label="Pagination">
                          <button
                            type="button"
                            disabled={currentPage === 1}
                            onClick={() => setPage(currentPage - 1)}
                            className="rounded-lg border border-purple-200 px-3 py-1.5 font-semibold text-[#4B0082] hover:bg-purple-50 disabled:opacity-40 disabled:hover:bg-transparent"
                          >
                            Prev
                          </button>
                          {pageNumbers.map((n, i) => (
                            <span key={n} className="flex items-center gap-1">
                              {i > 0 && n - pageNumbers[i - 1] > 1 && <span className="px-1 text-gray-400">…</span>}
                              <button
                                type="button"
                                aria-current={n === currentPage ? "page" : undefined}
                                onClick={() => setPage(n)}
                                className={`min-w-[2rem] rounded-lg px-2 py-1.5 font-semibold ${n === currentPage ? "bg-[#4B0082] text-white" : "text-[#4B0082] hover:bg-purple-50"}`}
                              >
                                {n}
                              </button>
                            </span>
                          ))}
                          <button
                            type="button"
                            disabled={currentPage === totalPages}
                            onClick={() => setPage(currentPage + 1)}
                            className="rounded-lg border border-purple-200 px-3 py-1.5 font-semibold text-[#4B0082] hover:bg-purple-50 disabled:opacity-40 disabled:hover:bg-transparent"
                          >
                            Next
                          </button>
                        </nav>
                      </div>
                    </div>
                  )}
                  </>
                )}
                </>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
