"use client";

import { promo } from "./api";
import { act, Field, Form, Panel, useLoad, Values, when } from "./ui";

/** View and save one promotion feature's settings (GET/PUT /admin/promotions/{path}). */
export default function ConfigPanel({ title, path, fields }: { title: string; path: string; fields: Field[] }) {
  const { data, error, reload } = useLoad(() => promo.get<Values>(path), path);
  const saved = data?.updatedAt
    ? `Last updated ${when(String(data.updatedAt))}${data.updatedBy ? ` by ${String(data.updatedBy)}` : ""}`
    : null;
  return (
    <Panel title={title}>
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : !data ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : (
        <>
          <Form
            key={String(data.updatedAt)}
            fields={fields}
            initial={data}
            submitLabel="Save configuration"
            onSubmit={(values) => act(() => promo.put(path, values), "Configuration saved", reload)}
            footnote={saved}
          />
          {/* Grouped forms show this inside their footer. */}
          {saved && !fields.some((f) => f.group) ? <p className="mt-2 text-xs text-gray-400">{saved}</p> : null}
        </>
      )}
    </Panel>
  );
}
