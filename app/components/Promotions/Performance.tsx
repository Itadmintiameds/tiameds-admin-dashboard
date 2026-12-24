"use client";

import { useState } from "react";
import { promo } from "./api";
import { input, PageTitle, Panel, Table, useLoad } from "./ui";

interface Summary {
  type: string;
  itemKey: string;
  sellerId: string;
  impressions: number;
  clicks: number;
  clickRate: number;
}

const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function AdminPerformance() {
  const [from, setFrom] = useState(() => day(30));
  const [to, setTo] = useState(() => day(0));
  const query = `stats?from=${from}&to=${to}`;
  const stats = useLoad(() => promo.get<Summary[]>(query), query);

  return (
    <>
      <PageTitle title="Promotion performance" subtitle="Times shown and clicked, per promoted item." />
      <Panel
        title="Results"
        actions={
          <div className="flex items-center gap-2 text-sm">
            <input type="date" className={`${input} !w-auto`} value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            to
            <input type="date" className={`${input} !w-auto`} value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        }
      >
        <Table
          head={["Type", "Item", "Seller", "Shown", "Clicks", "Click rate"]}
          error={stats.error}
          rows={stats.data?.map((s) => [s.type.replace(/_/g, " "), s.itemKey, s.sellerId, s.impressions, s.clicks, `${s.clickRate}%`]) ?? null}
        />
      </Panel>
    </>
  );
}
