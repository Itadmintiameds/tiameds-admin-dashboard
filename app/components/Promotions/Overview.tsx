"use client";

import { Page, promo } from "./api";
import { PageTitle, useLoad } from "./ui";

const TILES = [
  { label: "Featured purchases awaiting payment", path: "featured-purchases?status=AWAITING_PAYMENT", href: "/admin/featured" },
  { label: "Live featured purchases", path: "featured-purchases?status=LIVE", href: "/admin/featured" },
  { label: "Deals awaiting approval", path: "deals?status=PENDING_APPROVAL", href: "/admin/deals" },
  { label: "Deals awaiting payment", path: "deals?status=AWAITING_PAYMENT", href: "/admin/deals" },
  { label: "Live deals", path: "deals?status=LIVE", href: "/admin/deals" },
  { label: "Seller features awaiting payment", path: "brand-subscriptions?status=PENDING_PAYMENT", href: "/admin/brands" },
  { label: "Active seller features", path: "brand-subscriptions?status=ACTIVE", href: "/admin/brands" },
];

function Tile({ label, path, href, onOpen }: (typeof TILES)[number] & { onOpen: (tab: string) => void }) {
  const { data, error } = useLoad(() => promo.get<Page<unknown>>(`${path}&size=1`), path);
  return (
    <button type="button" onClick={() => onOpen(href.split("/").pop()!)} className="text-left rounded-xl border border-gray-200 bg-white p-4 shadow-sm hover:border-purple-300">
      <p className="text-3xl font-bold text-[#4B0082]">{error ? "!" : data ? data.total : "-"}</p>
      <p className="mt-1 text-sm text-gray-600">{error || label}</p>
    </button>
  );
}

export default function AdminHome({ onOpen }: { onOpen: (tab: string) => void }) {
  return (
    <>
      <PageTitle title="Dashboard" subtitle="What needs your attention across the landing-page promotions." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TILES.map((tile) => (
          <Tile key={tile.path} {...tile} onOpen={onOpen} />
        ))}
      </div>
    </>
  );
}
