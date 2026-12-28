"use client";

import { useState } from "react";
import { Page, promo } from "./api";
import ConfigPanel from "./ConfigPanel";
import { act, askPaymentReference, btn, btnDanger, ListFooter, money, PAGE_SIZES, PageTitle, Panel, Status, Table, Tabs, useLoad } from "./ui";

interface Subscription {
  paidAt: string | null;
  subscriptionId: number;
  brandName: string;
  sellerId: string;
  tagline: string | null;
  bannerUrl: string | null;
  startDate: string;
  endDate: string;
  feeAmount: number;
  status: string;
  paymentReference: string | null;
  contentStatus: string | null;
}

export default function AdminBrands() {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const query = `brand-subscriptions?page=${page}&size=${size}`;
  const subs = useLoad(() => promo.get<Page<Subscription>>(query), query);
  const subPost = (path: string, done: string, body?: unknown) => act(() => promo.post(`brand-subscriptions/${path}`, body), done, subs.reload);

  return (
    <>
      <PageTitle title="Featured Brands" subtitle="Featured sellers: charges, limits and bookings." />
      <Tabs
        label="Featured Brands sections"
        tabs={[
          {
            id: "bookings",
            label: `Bookings${subs.data ? ` (${subs.data.total})` : ""}`,
            content: (
              <Panel title={`Bookings${subs.data ? ` (${subs.data.total})` : ""}`}>
                <Table
                  head={["Booking", "Seller", "Period", "Charge", "Content", "Status", "Actions"]}
                  error={subs.error}
                  rows={
                    subs.data?.content.map((s) => [
                      `#${s.subscriptionId}`,
                      <div key="b">
                        <p className="font-medium text-gray-900">{s.brandName}</p>
                        <p className="text-xs text-gray-500">Seller {s.sellerId}</p>
                      </div>,
                      `${s.startDate} to ${s.endDate}`,
                      <div key="f">
                        <p>{money(s.feeAmount)}</p>
                        <p className="text-xs text-gray-500">{s.paymentReference}</p>
                      </div>,
                      <div key="c" className="space-y-1 text-xs">
                        {s.tagline && <p>{s.tagline}</p>}
                        {s.bannerUrl && /^https?:\/\//.test(s.bannerUrl) && (
                          <a href={s.bannerUrl} target="_blank" rel="noreferrer">View banner</a>
                        )}
                        {s.contentStatus && <Status value={s.contentStatus} />}
                      </div>,
                      <div key="s">
                        <Status value={s.status} />
                        {s.paidAt && <p className="mt-1"><Status value="PAID" /></p>}
                      </div>,
                      <div key="a" className="flex flex-wrap gap-1">
                        {s.contentStatus?.startsWith("PENDING") && (
                          <>
                            <button type="button" className={btn} onClick={() => subPost(`${s.subscriptionId}/content/approve`, "Content approved")}>Approve content</button>
                            <button
                              type="button"
                              className={btnDanger}
                              onClick={() => {
                                const reason = window.prompt("Reason for rejecting the content:")?.trim();
                                if (reason) subPost(`${s.subscriptionId}/content/reject`, "Content rejected", { reason });
                              }}
                            >
                              Reject content
                            </button>
                          </>
                        )}
                        {s.status === "PENDING_PAYMENT" && (
                          <button
                            type="button"
                            className={btn}
                            onClick={() => {
                              const reference = askPaymentReference();
                              if (reference) subPost(`${s.subscriptionId}/payment`, "Payment recorded", { reference });
                            }}
                          >
                            Confirm payment
                          </button>
                        )}
                        {["PENDING_PAYMENT", "SCHEDULED", "ACTIVE"].includes(s.status) && (
                          <button
                            type="button"
                            className={btnDanger}
                            onClick={() => window.confirm(`Cancel booking #${s.subscriptionId}?`) && subPost(`${s.subscriptionId}/cancel`, "Booking cancelled")}
                          >
                            Cancel
                          </button>
                        )}
                      </div>,
                    ]) ?? null
                  }
                />
                {subs.data && <ListFooter page={page} size={size} total={subs.data.total} shown={subs.data.content.length} totalPages={subs.data.totalPages} onPage={setPage} onSize={setSize} />}
              </Panel>
            ),
          },
          {
            id: "config",
            label: "Configuration",
            content: (
              <ConfigPanel
                title="Promotional and display configuration"
                path="brand-config"
                fields={[
                  { name: "enabled", label: "Featured Brands enabled", type: "checkbox" },
                  { name: "feePerDay", label: "Charge per seller per day (₹, before GST)", type: "number", step: "0.01", required: true },
                  { name: "minDays", label: "Minimum days", type: "number", required: true },
                  { name: "maxDays", label: "Maximum days", type: "number", required: true },
                  { name: "maxDaysAhead", label: "Book up to (days ahead)", type: "number", required: true },
                  { name: "maxActiveBrands", label: "Maximum sellers on show", type: "number", required: true },
                  { name: "rotationMinutes", label: "Rotate every (minutes)", type: "number", required: true },
                  { name: "paymentWindowHours", label: "Payment window (hours)", type: "number", required: true },
                  { name: "maxPendingPerSeller", label: "Unpaid bookings allowed per seller", type: "number", required: true },
                ]}
              />
            ),
          },
        ]}
      />
    </>
  );
}
