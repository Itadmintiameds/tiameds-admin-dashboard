import Link from "next/link";

const VIEWS = [
  { key: "cards", label: "Our ad cards", href: "/components/AdCards" },
  { key: "sellers", label: "Seller ads", href: "/components/AdCampaigns" },
] as const;

/** Banner Ads is one menu entry: this picks between the house cards and the sellers' paid requests. */
export default function BannerAdsSwitch({ current }: { current: (typeof VIEWS)[number]["key"] }) {
  return (
    <nav aria-label="Banner ads" className="inline-flex rounded-xl border border-purple-200 bg-white p-1">
      {VIEWS.map((view) => (
        <Link
          key={view.key}
          href={view.href}
          aria-current={current === view.key ? "page" : undefined}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${current === view.key ? "bg-[#4B0082] text-white" : "text-[#4B0082] hover:bg-purple-50"}`}
        >
          {view.label}
        </Link>
      ))}
    </nav>
  );
}
