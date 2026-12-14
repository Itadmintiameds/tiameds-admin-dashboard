import axios from "axios";
import { API_BASE_URL, REVIEWER } from "./config";

// ---------------------------------------------------------------- house cards

export type AdDisplayStatus = "LIVE" | "SCHEDULED" | "EXPIRED" | "HIDDEN";

/** An ad card as the admin API returns it. Times are UTC instants (ISO-8601). */
export interface AdBanner {
  id: number;
  title: string;
  subtitle?: string | null;
  badgeText?: string | null;
  buttonText?: string | null;
  imageUrl: string;
  altText?: string | null;
  linkUrl?: string | null;
  productId?: string | null;
  targetUrl?: string | null;
  openInNewTab?: boolean | null;
  displayOrder?: number | null;
  active?: boolean | null;
  startAt?: string | null;
  endAt?: string | null;
  displayStatus?: AdDisplayStatus;
  clickCount?: number | null;
  impressionCount?: number | null;
  ctr?: number | null;
  campaignId?: number | null;
  slotId?: number | null;
  version?: number | null;
}

export interface AdBannerInput {
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  imageUrl: string;
  altText: string;
  linkUrl: string;
  productId: string;
  openInNewTab: boolean;
  displayOrder: number;
  active: boolean;
  /** datetime-local value in the browser's zone; converted to a UTC instant when sent. */
  startAt: string | null;
  endAt: string | null;
  version?: number | null;
}

/** UTC instant -> value for <input type="datetime-local"> in the viewer's own zone. */
export function toLocalInput(instant?: string | null): string | null {
  if (!instant) return null;
  const d = new Date(instant);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local value (viewer's zone) -> UTC instant the server stores. */
export function toInstant(local?: string | null): string | null {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface PageResult<T> {
  content: T[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
}

// Plain axios on purpose: these calls go through the same-origin /api/v1 proxy, which adds the admin key
// server-side. X-Admin-Actor is only an attribution aid for the audit trail.
function client() {
  return axios.create({ baseURL: `${API_BASE_URL}/admin/ads`, headers: { "X-Admin-Actor": REVIEWER } });
}

/** Where the customer storefront lives; relative image paths (e.g. /assets/...) are served from there. */
export const STOREFRONT_URL = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "http://localhost:3000").replace(/\/$/, "");

export const resolveImage = (url: string) => (url.startsWith("/") ? `${STOREFRONT_URL}${url}` : url);

export function adErrorMessage(error: unknown, fallback = "Something went wrong"): string {
  const body = (error as { response?: { data?: { message?: string; data?: unknown } } })?.response?.data;
  if (!body) return (error as Error)?.message || fallback;
  const details = body.data && typeof body.data === "object" ? Object.values(body.data as Record<string, string>).join(", ") : "";
  return [body.message, details].filter(Boolean).join(": ") || fallback;
}

export const isUnauthorized = (error: unknown) =>
  [401, 403].includes((error as { response?: { status?: number } })?.response?.status ?? 0);

const wire = (input: AdBannerInput) => ({ ...input, startAt: toInstant(input.startAt), endAt: toInstant(input.endAt) });

export const listAds = async (): Promise<AdBanner[]> => (await client().get("/all")).data?.data ?? [];
export const createAd = async (input: AdBannerInput): Promise<AdBanner> => (await client().post("", wire(input))).data?.data;
export const updateAd = async (id: number, input: AdBannerInput): Promise<AdBanner> =>
  (await client().put(`/${id}`, wire(input))).data?.data;
export const setAdActive = async (id: number, value: boolean): Promise<AdBanner> =>
  (await client().patch(`/${id}/active`, null, { params: { value } })).data?.data;
export const deleteAd = async (id: number): Promise<void> => {
  await client().delete(`/${id}`);
};
export const reorderAds = async (ids: number[]): Promise<AdBanner[]> => (await client().put("/order", { ids })).data?.data ?? [];
export async function uploadAdImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  return (await client().post("/upload-image", form)).data?.data?.url;
}

// ---------------------------------------------------------------- slots (rate card)

export interface AdSlot {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  tier: "PREMIUM" | "STANDARD";
  position: number;
  pricePerDay: number;
  minDays: number;
  maxDays: number;
  capacity: number;
  active: boolean;
  version: number;
}

export type AdSlotInput = Omit<AdSlot, "id" | "version"> & { version?: number };

export const listSlots = async (): Promise<AdSlot[]> => (await client().get("/slots")).data?.data ?? [];
export const createSlot = async (input: AdSlotInput): Promise<AdSlot> => (await client().post("/slots", input)).data?.data;
export const updateSlot = async (id: number, input: AdSlotInput): Promise<AdSlot> =>
  (await client().put(`/slots/${id}`, input)).data?.data;

export interface AdCalendarRow {
  slot: AdSlot;
  peakUsage: number;
  bookings: { campaignId: number; sellerId: string; sellerName: string; title: string; status: CampaignStatus; startDate: string; endDate: string }[];
}
export const getCalendar = async (from: string, to: string): Promise<AdCalendarRow[]> =>
  (await client().get("/calendar", { params: { from, to } })).data?.data ?? [];

// ---------------------------------------------------------------- campaigns (seller-paid)

export type CampaignStatus =
  | "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "SCHEDULED" | "LIVE"
  | "PAUSED" | "EXPIRED" | "REJECTED" | "CANCELLED";

export interface CampaignEvent {
  fromStatus?: CampaignStatus | null;
  toStatus?: CampaignStatus | null;
  actor: string;
  actorType: string;
  note?: string | null;
  at: string;
}

export interface AdCampaign {
  id: number;
  sellerId: string;
  sellerName: string;
  slotId: number;
  slotCode: string;
  slotName: string;
  title: string;
  subtitle?: string | null;
  badgeText?: string | null;
  buttonText?: string | null;
  imageUrl: string;
  altText?: string | null;
  linkUrl?: string | null;
  productId?: string | null;
  startDate: string;
  endDate: string;
  days: number;
  pricePerDay: number;
  amount: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  status: CampaignStatus;
  rejectionReason?: string | null;
  adminNote?: string | null;
  paymentStatus: "UNPAID" | "PAID" | "PARTIALLY_REFUNDED" | "REFUNDED";
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paidAmount?: number | null;
  paidAt?: string | null;
  holdExpiresAt?: string | null;
  refundAmount?: number | null;
  refundDueAt?: string | null;
  refundSettledAt?: string | null;
  refundReference?: string | null;
  bannerId?: number | null;
  createdAt: string;
  version: number;
  events?: CampaignEvent[];
}

export interface CampaignFilter {
  status?: string;
  q?: string;
  sellerId?: string;
  paymentStatus?: string;
  page?: number;
  size?: number;
}

export const searchCampaigns = async (f: CampaignFilter): Promise<PageResult<AdCampaign>> =>
  (await client().get("/campaigns", { params: f })).data?.data;
export const getCampaign = async (id: number): Promise<AdCampaign> => (await client().get(`/campaigns/${id}`)).data?.data;

type CampaignAction = "approve" | "reject" | "request-changes" | "payment" | "pause" | "resume" | "takedown" | "refund-settled" | "creative";
export const campaignAction = async (id: number, action: CampaignAction, body?: Record<string, unknown>): Promise<AdCampaign> =>
  (await client().post(`/campaigns/${id}/${action}`, body ?? {})).data?.data;

// ---------------------------------------------------------------- reports, settings, audit, blocked sellers

export interface AdReport {
  from: string;
  to: string;
  money: { revenueNet: number; gstCollected: number; grossReceived: number; refundsDue: number; refundsSettled: number; paidCampaigns: number };
  inventory: { liveCampaigns: number; scheduledCampaigns: number; pausedCampaigns: number; fillRatePercent: number };
  attention: { awaitingReview: number; awaitingPayment: number; expiringIn7Days: number; refundsToSettle: number };
  performance: { impressions: number; clicks: number; ctrPercent: number | null };
  topSellers: { sellerId: string; sellerName: string; campaigns: number; grossPaid: number }[];
  slots: { code: string; name: string; capacity: number; bookedSlotDays: number; availableSlotDays: number; fillRatePercent: number; revenueNet: number }[];
}

export const getReport = async (from?: string, to?: string): Promise<AdReport> =>
  (await client().get("/reports/overview", { params: { from, to } })).data?.data;

export async function downloadCampaignsCsv(from?: string, to?: string): Promise<void> {
  const res = await client().get("/reports/campaigns.csv", { params: { from, to }, responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ad-campaigns.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export const getSettings = async (): Promise<Record<string, string>> => (await client().get("/settings")).data?.data ?? {};
export const saveSettings = async (changes: Record<string, string>): Promise<Record<string, string>> =>
  (await client().put("/settings", changes)).data?.data ?? {};

export interface AuditEntry {
  auditId: number;
  entityType: string;
  entityId: string;
  action: string;
  actor: string;
  summary?: string | null;
  createdAt: string;
}
export const getAudit = async (page = 0, entityType?: string): Promise<PageResult<AuditEntry>> =>
  (await client().get("/audit", { params: { page, size: 25, entityType: entityType || undefined } })).data?.data;

export interface BlockedSeller {
  sellerId: string;
  reason: string;
  blockedBy: string;
  createdAt: string;
}
export const listBlockedSellers = async (): Promise<BlockedSeller[]> => (await client().get("/blocked-sellers")).data?.data ?? [];
export const blockSeller = async (sellerId: string, reason: string): Promise<void> => {
  await client().post(`/blocked-sellers/${encodeURIComponent(sellerId)}`, { reason });
};
export const unblockSeller = async (sellerId: string): Promise<void> => {
  await client().delete(`/blocked-sellers/${encodeURIComponent(sellerId)}`);
};
