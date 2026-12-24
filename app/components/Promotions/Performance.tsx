"use client";

import { useState } from "react";
import { promo } from "./api";
import { input, ListFooter, PAGE_SIZES, PageTitle, Panel, Table, useLoad } from "./ui";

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
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  // The server returns every result for the period, so paging happens here.
  const total = stats.data?.length ?? 0;
  const totalPages = Math.ceil(total / size);
  const shown = stats.data?.slice(page * size, (page + 1) * size);

  return (
    <>
      <PageTitle title="Promotion performance" subtitle="Times shown and clicked, per promoted item." />
      <Panel
        title="Results"
        actions={
          <div className="flex items-center gap-2 text-sm">
            <input type="date" className={`${input} !w-auto`} value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(0); }} />
            to
            <input type="date" className={`${input} !w-auto`} value={to} min={from} onChange={(e) => { setTo(e.target.value); setPage(0); }} />
          </div>
        }
      >
        <Table
          head={["Type", "Item", "Seller", "Shown", "Clicks", "Click rate"]}
          error={stats.error}
          rows={shown?.map((s) => [s.type.replace(/_/g, " "), s.itemKey, s.sellerId, s.impressions, s.clicks, `${s.clickRate}%`]) ?? null}
        />
        {shown && <ListFooter page={page} size={size} total={total} shown={shown.length} totalPages={totalPages} onPage={setPage} onSize={setSize} />}
      </Panel>
    </>
  );
}
