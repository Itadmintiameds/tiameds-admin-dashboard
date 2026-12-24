"use client";

import { useState } from "react";
import { Page, promo } from "./api";
import ConfigPanel from "./ConfigPanel";
import { act, askPaymentReference, btn, btnDanger, input, ListFooter, money, PAGE_SIZES, PageTitle, Panel, Status, Table, Tabs, useLoad } from "./ui";

interface Deal {
  paidAt: string | null;
  dealId: number;
  sellerId: string;
  productName: string;
  dealDate: string;
  dealPrice: number;
  listPrice: number;
  feeAmount: number;
  quantityLimit: number | null;
  unitsSold: number;
  status: string;
  paymentReference: string | null;
  rejectionReason: string | null;
}

const STATUSES = ["PENDING_APPROVAL", "AWAITING_PAYMENT", "SCHEDULED", "LIVE", "ENDED", "REJECTED", "CANCELLED", "EXPIRED"];

export default function AdminDeals() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const query = `deals?page=${page}&size=${size}${status ? `&status=${status}` : ""}`;
  const { data, error, reload } = useLoad(() => promo.get<Page<Deal>>(query), query);
  if (data && page > 0 && page >= data.totalPages) setPage(Math.max(data.totalPages - 1, 0));
  const post = (path: string, done: string, body?: unknown) => act(() => promo.post(path, body), done, reload);

  const rows = data?.content.map((d) => [
    `#${d.dealId}`,
    <div key="p">
      <p className="font-medium text-gray-900">{d.productName}</p>
      <p className="text-xs text-gray-500">Seller {d.sellerId}</p>
    </div>,
    d.dealDate,
    <div key="price">
      <p className="font-semibold">{money(d.dealPrice)}</p>
      <p className="text-xs text-gray-400 line-through">{money(d.listPrice)}</p>
    </div>,
    `${d.unitsSold} / ${d.quantityLimit ?? "no limit"}`,
    <div key="fee">
      <p>{money(d.feeAmount)}</p>
      <p className="text-xs text-gray-500">{d.paymentReference}</p>
    </div>,
    <div key="s">
      <Status value={d.status} />
      {d.paidAt && <p className="mt-1"><Status value="PAID" /></p>}
      {d.rejectionReason && <p className="mt-1 text-xs text-gray-500">{d.rejectionReason}</p>}
    </div>,
    <div key="a" className="flex flex-wrap gap-1">
      {d.status === "PENDING_APPROVAL" && (
        <>
          <button type="button" className={btn} onClick={() => post(`deals/${d.dealId}/approve`, "Deal approved")}>Approve</button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              const reason = window.prompt("Reason for rejecting this deal:")?.trim();
              if (reason) post(`deals/${d.dealId}/reject`, "Deal rejected", { reason });
            }}
          >
            Reject
          </button>
        </>
      )}
      {d.status === "AWAITING_PAYMENT" && (
        <button
          type="button"
          className={btn}
          onClick={() => {
            const reference = askPaymentReference();
            if (reference) post(`deals/${d.dealId}/payment`, "Payment recorded", { reference });
          }}
        >
          Confirm payment
        </button>
      )}
      {["AWAITING_PAYMENT", "SCHEDULED", "LIVE"].includes(d.status) && (
        <button
          type="button"
          className={btnDanger}
          onClick={() => window.confirm(`Cancel deal #${d.dealId}?`) && post(`deals/${d.dealId}/cancel`, "Deal cancelled")}
        >
          Cancel
        </button>
      )}
    </div>,
  ]);

  return (
    <>
      <PageTitle title="Deals of the Day" subtitle="Charges and limits, and every deal sellers have requested." />
      <Tabs
        label="Deals of the Day sections"
        tabs={[
          {
            id: "history",
            label: `Seller deals history${data ? ` (${data.total})` : ""}`,
            content: (
              <Panel
                title={`Seller deals${data ? ` (${data.total})` : ""}`}
                actions={
                  <select className={`${input} !w-auto`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
                    <option value="">All statuses</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                    ))}
                  </select>
                }
              >
                <Table head={["Deal", "Product", "Date", "Price", "Sold", "Charge", "Status", "Actions"]} rows={rows ?? null} error={error} />
                {data && <ListFooter page={page} size={size} total={data.total} shown={data.content.length} totalPages={data.totalPages} onPage={setPage} onSize={setSize} />}
              </Panel>
            ),
          },
          {
            id: "config",
            label: "Configuration",
            content: (
              <div>
                <ConfigPanel
                  title="Promotional configuration"
                  path="deal-config"
                  fields={[
                    { name: "enabled", label: "Deals of the Day enabled", type: "checkbox", hint: "When off, sellers cannot book new deals." },
                    { name: "feePerDay", label: "Charge per product per day (₹)", type: "number", step: "0.01", required: true, group: "Pricing and limits", hint: "Before GST." },
                    { name: "maxDealsPerDay", label: "Maximum deals per day", type: "number", required: true, group: "Pricing and limits", hint: "Across all sellers." },
                    { name: "minDiscountPercent", label: "Minimum discount (%)", type: "number", step: "0.01", required: true, group: "Pricing and limits", hint: "Lowest discount a seller can offer." },
                    { name: "maxDaysAhead", label: "Book up to (days ahead)", type: "number", required: true, group: "Booking and payment", hint: "How early a seller can book a date." },
                    { name: "paymentWindowHours", label: "Payment window (hours)", type: "number", required: true, group: "Booking and payment", hint: "After approval; ends sooner if the deal day starts." },
                  ]}
                />
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
