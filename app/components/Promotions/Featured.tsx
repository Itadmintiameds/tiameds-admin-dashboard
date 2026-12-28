"use client";

import { useState } from "react";
import { Page, promo } from "./api";
import ConfigPanel from "./ConfigPanel";
import { act, askPaymentReference, btn, btnDanger, Field, Form, ListFooter, money, PAGE_SIZES, PageTitle, Panel, Status, Table, Tabs, useLoad, Values } from "./ui";

interface Plan {
  planId: number;
  code: string;
  name: string;
  description: string | null;
  maxProducts: number;
  durationDays: number;
  price: number;
  weight: number;
  active: boolean;
}

interface Purchase {
  paidAt: string | null;
  purchaseId: number;
  sellerId: string;
  planName: string;
  feeAmount: number;
  startDate: string;
  endDate: string;
  status: string;
  productIds: string[];
  paymentReference: string | null;
}

const PLAN_FIELDS: Field[] = [
  { name: "code", label: "Plan code", required: true, hint: "2-40 characters: A-Z, 0-9, _" },
  { name: "name", label: "Plan name", required: true },
  { name: "description", label: "Description" },
  { name: "maxProducts", label: "Maximum products", type: "number", required: true },
  { name: "durationDays", label: "Duration (days)", type: "number", required: true },
  { name: "price", label: "Charge per plan (₹, before GST)", type: "number", step: "0.01", required: true },
  { name: "weight", label: "Rotation weight", type: "number", required: true },
  { name: "active", label: "Active (sellers can buy it)", type: "checkbox" },
];

export default function AdminFeatured() {
  const plans = useLoad(() => promo.get<Plan[]>("featured-plans"), "plans");
  const [editing, setEditing] = useState<Plan | "new" | null>(null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const query = `featured-purchases?page=${page}&size=${size}`;
  const purchases = useLoad(() => promo.get<Page<Purchase>>(query), query);

  const savePlan = (values: Values) =>
    act(
      () => (editing && editing !== "new" ? promo.put(`featured-plans/${editing.planId}`, values) : promo.post("featured-plans", values)),
      "Plan saved",
      () => {
        setEditing(null);
        plans.reload();
      }
    );

  return (
    <>
      <PageTitle title="Featured Products" subtitle="Promotional plans and charges, display rotation and seller purchases." />
      <Tabs
        label="Featured Products sections"
        tabs={[
          {
            id: "purchases",
            label: `Seller purchases${purchases.data ? ` (${purchases.data.total})` : ""}`,
            content: (
              <Panel title={`Seller purchases${purchases.data ? ` (${purchases.data.total})` : ""}`}>
                <Table
                  head={["Purchase", "Seller", "Plan", "Period", "Products", "Charge", "Status", "Actions"]}
                  error={purchases.error}
                  rows={
                    purchases.data?.content.map((p) => [
                      `#${p.purchaseId}`,
                      p.sellerId,
                      p.planName,
                      `${p.startDate} to ${p.endDate}`,
                      <span key="ids" className="text-xs text-gray-600">{p.productIds.join(", ")}</span>,
                      <div key="f">
                        <p>{money(p.feeAmount)}</p>
                        <p className="text-xs text-gray-500">{p.paymentReference}</p>
                      </div>,
                      <div key="s">
                        <Status value={p.status} />
                        {p.paidAt && <p className="mt-1"><Status value="PAID" /></p>}
                      </div>,
                      <div key="a" className="flex flex-wrap gap-1">
                        {p.status === "AWAITING_PAYMENT" && (
                          <button
                            type="button"
                            className={btn}
                            onClick={() => {
                              const reference = askPaymentReference();
                              if (reference) act(() => promo.post(`featured-purchases/${p.purchaseId}/payment`, { reference }), "Payment recorded", purchases.reload);
                            }}
                          >
                            Confirm payment
                          </button>
                        )}
                        {["AWAITING_PAYMENT", "SCHEDULED", "LIVE"].includes(p.status) && (
                          <button
                            type="button"
                            className={btnDanger}
                            onClick={() =>
                              window.confirm(`Cancel purchase #${p.purchaseId}?`) &&
                              act(() => promo.post(`featured-purchases/${p.purchaseId}/cancel`), "Purchase cancelled", purchases.reload)
                            }
                          >
                            Cancel
                          </button>
                        )}
                      </div>,
                    ]) ?? null
                  }
                />
                {purchases.data && <ListFooter page={page} size={size} total={purchases.data.total} shown={purchases.data.content.length} totalPages={purchases.data.totalPages} onPage={setPage} onSize={setSize} />}
              </Panel>
            ),
          },
          {
            id: "plans",
            label: "Promotional plans",
            content: (
              <Panel title="Promotional plans" actions={<button type="button" className={btn} onClick={() => setEditing("new")}>Add new plan</button>}>
                {editing && (
                  <div className="mb-4 rounded-lg bg-gray-50 p-3">
                    <Form
                      key={editing === "new" ? "new" : editing.planId}
                      fields={PLAN_FIELDS}
                      initial={editing === "new" ? { active: true, weight: 1 } : (editing as unknown as Values)}
                      submitLabel="Save plan"
                      onSubmit={savePlan}
                      onCancel={() => setEditing(null)}
                    />
                  </div>
                )}
                <Table
                  head={["Plan", "Products", "Duration", "Charge", "Weight", "Status", ""]}
                  error={plans.error}
                  rows={
                    plans.data?.map((p) => [
                      <div key="n">
                        <p className="font-medium text-gray-900">{p.name}</p>
                        <p className="text-xs text-gray-500">{p.code}</p>
                      </div>,
                      p.maxProducts,
                      `${p.durationDays} days`,
                      money(p.price),
                      p.weight,
                      <Status key="s" value={p.active ? "ACTIVE" : "INACTIVE"} />,
                      <button key="e" type="button" className={btn} onClick={() => setEditing(p)}>Edit</button>,
                    ]) ?? null
                  }
                />
              </Panel>
            ),
          },
          {
            id: "config",
            label: "Display configuration",
            content: (
              <ConfigPanel
                title="Display configuration"
                path="featured-config"
                fields={[
                  { name: "enabled", label: "Featured Products enabled", type: "checkbox" },
                  { name: "displayCount", label: "Products in the section", type: "number", required: true },
                  { name: "rotationMinutes", label: "Rotate the selection every (minutes)", type: "number", required: true },
                  { name: "maxDaysAhead", label: "Book up to (days ahead)", type: "number", required: true },
                  { name: "paymentWindowHours", label: "Payment window (hours)", type: "number", required: true },
                ]}
              />
            ),
          },
          {
            id: "blocked",
            label: "Blocked products",
            content: (
              <BlockedProducts />
            ),
          },
        ]}
      />
    </>
  );
}

function BlockedProducts() {
  const blocked = useLoad(() => promo.get<{ productId: string; reason: string; blockedBy: string }[]>("blocked-products"), "blocked");
  return (
    <Panel title="Products blocked from promotion">
      <Form
        fields={[
          { name: "productId", label: "Product ID", required: true },
          { name: "reason", label: "Reason", required: true },
        ]}
        submitLabel="Block product"
        onSubmit={(v) =>
          act(() => promo.put(`blocked-products/${encodeURIComponent(String(v.productId))}`, { reason: v.reason }), "Product blocked", blocked.reload)
        }
      />
      <Table
        head={["Product", "Reason", "Blocked by", ""]}
        error={blocked.error}
        empty="No products are blocked."
        rows={
          blocked.data?.map((b) => [
            b.productId,
            b.reason,
            b.blockedBy,
            <button
              key="u"
              type="button"
              className={btn}
              onClick={() => act(() => promo.del(`blocked-products/${encodeURIComponent(b.productId)}`), "Product unblocked", blocked.reload)}
            >
              Unblock
            </button>,
          ]) ?? null
        }
      />
    </Panel>
  );
}
