"use client";

import { trendingAdmin } from "./api";
import { act, btn, Field, Form, PageTitle, Panel, Status, Table, Tabs, useLoad, Values, when } from "./ui";

interface ConfigView {
  config: Values & { configRef: string; effectiveFrom: string; configuredBy: string };
  status: string;
}

interface Ranking {
  weightedMode: boolean;
  computedAt: string | null;
  stale: boolean;
  minScore: number;
  ranked: { rank: number; productId: string; sellerId: string; score: number; purchasingBuyers: number; cartBuyers: number; viewBuyers: number; growthScore: number }[];
}

// SRS Case 18 example values, used until a configuration has been saved.
const DEFAULTS: Values = {
  enabled: true, periodDays: 7, refreshMinutes: 360, purchasingWeight: 50, cartWeight: 25, viewWeight: 15, growthWeight: 10,
  minPurchasingBuyers: 3, minScore: 20, maxRanked: 50, maxRankingAgeMinutes: 720, visibleCards: 4, diversityEnabled: true, maxPerSeller: 2,
};

const num = (name: string, label: string): Field => ({ name, label, type: "number", required: true });

const FIELDS: Field[] = [
  { name: "enabled", label: "Trending Products enabled", type: "checkbox" },
  num("periodDays", "Evaluation period (days)"),
  num("refreshMinutes", "Recalculate every (minutes)"),
  num("purchasingWeight", "Purchasing buyer weightage (%)"),
  num("cartWeight", "Add to cart weightage (%)"),
  num("viewWeight", "Product view weightage (%)"),
  num("growthWeight", "Demand growth weightage (%)"),
  num("minPurchasingBuyers", "Minimum purchasing buyers"),
  num("minScore", "Minimum trending score"),
  num("maxRanked", "Maximum ranked products"),
  num("maxRankingAgeMinutes", "Maximum ranking age (minutes)"),
  num("visibleCards", "Visible product cards"),
  { name: "diversityEnabled", label: "Seller diversity", type: "checkbox" },
  num("maxPerSeller", "Maximum products per seller"),
  { name: "remarks", label: "Remarks", type: "textarea" },
];

export default function AdminTrending() {
  const history = useLoad(() => trendingAdmin.get<ConfigView[]>("trending-config"), "config");
  const ranking = useLoad(() => trendingAdmin.get<Ranking>("trending-ranking"), "ranking");
  const current = history.data?.find((v) => v.status === "ACTIVE") ?? history.data?.[0];

  const save = (values: Values) => {
    const total = ["purchasingWeight", "cartWeight", "viewWeight", "growthWeight"].reduce((sum, k) => sum + Number(values[k]), 0);
    return act(
      async () => {
        if (total !== 100) throw new Error(`The four weightages must add up to 100 (now ${total}).`);
        // The server reads effectiveFrom as UTC; a new configuration takes effect immediately.
        await trendingAdmin.post("trending-config", { ...values, effectiveFrom: new Date().toISOString().slice(0, 19) });
      },
      "Configuration saved",
      () => {
        history.reload();
        ranking.reload();
      }
    );
  };

  return (
    <>
      <PageTitle title="Trending Products" subtitle="Ranking weightage, eligibility limits and the current ranking." />
      <Tabs
        label="Trending Products sections"
        tabs={[
          {
            id: "ranking",
            label: "Current ranking",
            content: (
              <Panel
                title="Current ranking"
                actions={
                  <button type="button" className={btn} onClick={() => act(() => trendingAdmin.post("trending-ranking/refresh"), "Recalculation run", ranking.reload)}>
                    Recalculate now
                  </button>
                }
              >
                {ranking.data && (
                  <p className="mb-2 text-xs text-gray-500">
                    Calculated {when(ranking.data.computedAt)}. Minimum score {ranking.data.minScore}.{ranking.data.stale ? " This ranking is too old and is hidden from buyers." : ""}
                  </p>
                )}
                <Table
                  head={["Rank", "Product", "Seller", "Score", "Buyers", "Cart", "Views", "Growth"]}
                  error={ranking.error}
                  empty="No product currently meets the eligibility limits."
                  rows={ranking.data?.ranked.map((r) => [r.rank, r.productId, r.sellerId, r.score, r.purchasingBuyers, r.cartBuyers, r.viewBuyers, r.growthScore]) ?? null}
                />
              </Panel>
            ),
          },
          {
            id: "config",
            label: "Configuration",
            content: (
              <Panel title="Trending and display configuration">
                {history.error ? (
                  <p className="text-sm text-red-700">{history.error}</p>
                ) : !history.data ? (
                  <p className="text-sm text-gray-500">Loading...</p>
                ) : (
                  <Form
                    key={current?.config.configRef ?? "default"}
                    fields={FIELDS}
                    initial={{ ...(current?.config ?? DEFAULTS), remarks: "" }}
                    submitLabel="Save as new configuration"
                    onSubmit={save}
                  />
                )}
              </Panel>
            ),
          },
          {
            id: "history",
            label: "Configuration history",
            content: (
              <Panel title="Configuration history">
                <Table
                  head={["Reference", "Effective from", "Configured by", "Status"]}
                  error={history.error}
                  empty="No configuration saved yet; the server defaults apply."
                  rows={
                    history.data?.map((v) => [
                      v.config.configRef,
                      // Stored as UTC without a zone marker.
                      when(`${v.config.effectiveFrom}Z`),
                      v.config.configuredBy,
                      <Status key="s" value={v.status} />,
                    ]) ?? null
                  }
                />
              </Panel>
            ),
          },
        ]}
      />
    </>
  );
}
