"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import TopHeader from "@/app/components/TopHeader";
import Sidebar from "@/app/components/Sidebar";
import Brands from "./Brands";
import Deals from "./Deals";
import Featured from "./Featured";
import Overview from "./Overview";
import Performance from "./Performance";
import Trending from "./Trending";
import { Notice, onNotice } from "./toast";

const SECTIONS = ["overview", "deals", "featured", "brands", "trending"];

function Promotions() {
  const router = useRouter();
  // The section comes from the sidebar submenu (?tab=...).
  const requested = useSearchParams().get("tab") ?? "";
  const tab = SECTIONS.includes(requested) ? requested : "overview";
  const open = (next: string) => router.push(`/components/Promotions?tab=${next}`);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [shownTab, setShownTab] = useState(tab);
  if (shownTab !== tab) {
    setShownTab(tab);
    setNotice(null);
  }
  useEffect(() => {
    onNotice(setNotice);
    return () => onNotice(null);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.kind === "ok" ? 4000 : 8000);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <div className="flex bg-gray-50 min-h-screen font-sans">
      <Sidebar activeCategory="promotions" activeType={tab} onSelect={(cat, type) => router.push(`/components/AdminDashboard?category=${cat}&tab=${type}`)} />
      <div className="flex-1 ml-64 flex flex-col min-h-screen relative">
        <TopHeader onLogout={() => router.push("/")} />
        <main className="flex-1 bg-[#F7F2FB] px-5 pb-8 pt-6 overflow-y-auto">
          <div className="w-full space-y-4">
            {notice && (
              <div role="status" className={`rounded-2xl px-4 py-3 text-sm font-medium ${notice.kind === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{notice.text}</div>
            )}
            {tab === "overview" && (
              <>
                <Overview onOpen={open} />
                <Performance />
              </>
            )}
            {tab === "deals" && <Deals />}
            {tab === "featured" && <Featured />}
            {tab === "brands" && <Brands />}
            {tab === "trending" && <Trending />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function PromotionsPage() {
  return (
    <Suspense>
      <Promotions />
    </Suspense>
  );
}
