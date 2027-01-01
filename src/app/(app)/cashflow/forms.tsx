"use client";

import { useMemo, useState } from "react";
import { ModalButton } from "@/components/Modal";
import { Button, Field, Input, Select } from "@/components/ui";
import { fmtVND } from "@/lib/format";
import { CONTRACT_CATEGORY, OWNER_SUPPLY_CATEGORY, PURCHASE_STATUS, OTHER_EXPENSE_CATEGORY, OTHER_EXPENSE_STATUS } from "@/lib/labels";
import { createPurchase, updatePurchase, createOtherExpense, updateOtherExpense, deleteOtherExpense } from "./actions";

const opts = (m: Record<string, string>) =>
  Object.entries(m).map(([v, l]) => (
    <option key={v} value={v}>{l}</option>
  ));

export function CreatePurchaseForm({ projectId }: { projectId: string }) {
  return (
    <ModalButton label="+ Hạng mục CĐT mua" title="Thêm hạng mục CĐT tự cung cấp">
      {(close) => (
        <form action={async (fd) => { await createPurchase(projectId, fd); close(); }} className="space-y-3">
          <Field label="Danh mục *"><Select name="category" required>{opts(OWNER_SUPPLY_CATEGORY)}</Select></Field>
          <Field label="Tên hạng mục *"><Input name="name" required placeholder="Gạch 60x60 Đồng Tâm — 120m²" /></Field>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Chi phí dự kiến (VND) *"><Input name="plannedCost" required inputMode="numeric" /></Field>
            <Field label="Cần có tại công trình trước ngày"><Input name="neededByDate" type="date" /></Field>
          </div>
          <Field label="Nhà cung cấp"><Input name="supplierName" /></Field>
          <div className="pt-2"><Button type="submit" variant="primary" className="w-full">Lưu</Button></div>
        </form>
      )}
    </ModalButton>
  );
}

type ForecastLineItem = {
  label: string;
  amount: number;
  isEstimated: boolean;
  type: string;
  category?: string;
  contractId?: string;
  contractCode?: string;
  contractTitle?: string;
  vendorName?: string;
};

export type CashflowChartItem = ForecastLineItem & { date: string };

function CashflowItemName({ item }: { item: Pick<ForecastLineItem, "contractTitle" | "label"> }) {
  return (
    <span className="block [overflow-wrap:anywhere] leading-4">
      {item.contractTitle && <strong className="block text-ink">{item.contractTitle}</strong>}
      <span className="block font-medium text-ink-2">{item.label}</span>
    </span>
  );
}

type ChartGranularity = "day" | "week" | "month" | "year";

const CHART_GRANULARITY_LABEL: Record<ChartGranularity, string> = {
  day: "Ngày",
  week: "Tuần",
  month: "Tháng",
  year: "Năm",
};

const CASHFLOW_SERIES = [
  { type: "contractor", shortLabel: "Hợp đồng", color: "var(--series-1)" },
  { type: "materials", shortLabel: "Vật tư", color: "var(--good)" },
  { type: "interior", shortLabel: "Nội thất", color: "var(--warning)" },
  { type: "equipment", shortLabel: "Thiết bị", color: "var(--serious)" },
  { type: "other", shortLabel: "Phát sinh", color: "var(--critical)" },
] as const;

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatChartAmount(value: number) {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000_000) return `${(value / 1_000_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tỷ`;
  if (absolute >= 1_000_000) return `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}tr`;
  if (absolute >= 1_000) return `${Math.round(value / 1_000).toLocaleString("vi-VN")}k`;
  return `${value.toLocaleString("vi-VN")}đ`;
}

function periodFor(dateValue: string, granularity: ChartGranularity) {
  const date = new Date(dateValue);
  if (granularity === "day") {
    return { key: localDateKey(date), label: `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}` };
  }
  if (granularity === "week") {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = start.getDay() || 7;
    start.setDate(start.getDate() - day + 1);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return {
      key: localDateKey(start),
      label: `${pad2(start.getDate())}/${pad2(start.getMonth() + 1)}–${pad2(end.getDate())}/${pad2(end.getMonth() + 1)}`,
    };
  }
  if (granularity === "month") {
    return {
      key: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`,
      label: `T${date.getMonth() + 1}/${date.getFullYear()}`,
    };
  }
  return { key: String(date.getFullYear()), label: String(date.getFullYear()) };
}

/** Biểu đồ phân bổ forecast theo thời gian; dữ liệu dùng chung với danh sách chi tiết bên dưới. */
export function CashflowAllocationChart({ items }: { items: CashflowChartItem[] }) {
  const [granularity, setGranularity] = useState<ChartGranularity>("month");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const buckets = useMemo(() => {
    const grouped = new Map<string, {
      key: string;
      label: string;
      total: number;
      byType: Record<string, number>;
      items: CashflowChartItem[];
    }>();
    for (const item of items) {
      const period = periodFor(item.date, granularity);
      const bucket = grouped.get(period.key) ?? {
        key: period.key,
        label: period.label,
        total: 0,
        byType: {},
        items: [],
      };
      bucket.total += item.amount;
      bucket.byType[item.type] = (bucket.byType[item.type] ?? 0) + item.amount;
      bucket.items.push(item);
      grouped.set(period.key, bucket);
    }
    return [...grouped.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((bucket) => ({ ...bucket, items: bucket.items.sort((a, b) => b.amount - a.amount) }));
  }, [granularity, items]);

  const maxTotal = Math.max(...buckets.map((bucket) => bucket.total), 1);
  const chartHeight = 210;
  const chartWidth = Math.max(680, buckets.length * (granularity === "day" ? 66 : 86));
  const activeKey = hoveredKey ?? selectedKey;
  const activeBucket = buckets.find((bucket) => bucket.key === activeKey) ?? buckets[0] ?? null;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div className="flex items-center gap-3 flex-wrap text-xs text-muted">
          {CASHFLOW_SERIES.map((series) => (
            <span key={series.type} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px]" style={{ background: series.color }} />
              {series.shortLabel}
            </span>
          ))}
        </div>
        <div className="inline-flex rounded-md border border-grid overflow-hidden" aria-label="Khoảng thời gian biểu đồ">
          {(Object.keys(CHART_GRANULARITY_LABEL) as ChartGranularity[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setGranularity(option);
                setSelectedKey(null);
                setHoveredKey(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold border-r border-grid last:border-r-0 ${
                granularity === option ? "bg-brand text-white" : "bg-surface text-ink-2 hover:text-ink"
              }`}
              aria-pressed={granularity === option}
            >
              {CHART_GRANULARITY_LABEL[option]}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <div className="mb-3 h-[126px] overflow-y-auto rounded-md border border-grid bg-page px-3 py-2 text-xs" aria-live="polite">
          {activeBucket && (
            <>
            <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-start gap-3 border-b border-grid bg-page pb-2">
              <span className="min-w-0 break-words font-semibold">{activeBucket.label}</span>
              <span className="money whitespace-nowrap text-right font-bold">{fmtVND(activeBucket.total)}</span>
            </div>
            <div className="divide-y divide-grid">
              {activeBucket.items.map((item, index) => {
                const series = CASHFLOW_SERIES.find((candidate) => candidate.type === item.type);
                const categoryLabel = item.category
                  ? item.type === "contractor"
                    ? CONTRACT_CATEGORY[item.category] ?? item.category
                    : item.category
                  : null;
                return (
                  <div key={`${item.type}-${item.label}-${index}`} className="grid grid-cols-[auto_minmax(0,1fr)_7.5rem] items-start gap-2 py-1.5">
                    <span className="mt-1 size-2 rounded-[2px]" style={{ background: series?.color ?? "var(--text-muted)" }} />
                    <span className="min-w-0">
                      <CashflowItemName item={item} />
                      <span className="block break-words text-[10px] leading-4 text-muted">
                        {series?.shortLabel ?? item.type}
                        {categoryLabel ? ` · ${categoryLabel}` : ""}
                        {item.isEstimated ? " · Dự kiến" : ""}
                      </span>
                    </span>
                    <span className="money whitespace-nowrap text-right font-semibold">{fmtVND(item.amount)}</span>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="flex" style={{ width: chartWidth }}>
            <div className="relative w-20 shrink-0 text-[10px] text-muted money" style={{ height: chartHeight + 32 }}>
              <span className="absolute right-3 top-0 -translate-y-1/2">{fmtVND(maxTotal)}</span>
              <span className="absolute right-3 top-1/2 -translate-y-1/2">{fmtVND(Math.round(maxTotal / 2))}</span>
              <span className="absolute right-3 bottom-7">0₫</span>
            </div>
            <div className="relative flex-1" style={{ height: chartHeight + 32 }}>
              <div className="absolute inset-x-0 top-0 border-t border-grid" />
              <div className="absolute inset-x-0 top-1/2 border-t border-grid" />
              <div className="absolute inset-x-0 bottom-8 border-t border-baseline" />
              <div className="absolute inset-0 bottom-8 flex items-end justify-around gap-3 px-2">
                {buckets.map((bucket) => (
                  <button
                    key={bucket.key}
                    type="button"
                    className={`group relative flex h-full min-w-10 flex-1 flex-col justify-end outline-none ${
                      selectedKey === bucket.key ? "[&>div]:ring-2 [&>div]:ring-brand [&>div]:ring-offset-2 [&>div]:ring-offset-surface" : ""
                    }`}
                    onClick={() => setSelectedKey((current) => current === bucket.key ? null : bucket.key)}
                    onMouseEnter={() => setHoveredKey(bucket.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onFocus={() => setHoveredKey(bucket.key)}
                    onBlur={() => setHoveredKey(null)}
                    aria-label={`${bucket.label}: ${fmtVND(bucket.total)}`}
                    aria-pressed={selectedKey === bucket.key}
                  >
                    {bucket.total > 0 && (
                      <span
                        className="money pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] font-semibold text-ink-2"
                        style={{ bottom: Math.max((bucket.total / maxTotal) * (chartHeight - 18), 2) + 3 }}
                      >
                        {formatChartAmount(bucket.total)}
                      </span>
                    )}
                    <div
                      className="mx-auto flex w-full max-w-12 flex-col-reverse overflow-hidden rounded-t-[4px] transition-[filter] group-hover:brightness-110 group-focus:brightness-110"
                      style={{ height: Math.max((bucket.total / maxTotal) * (chartHeight - 18), 2) }}
                    >
                      {CASHFLOW_SERIES.map((series) => {
                        const amount = bucket.byType[series.type] ?? 0;
                        if (!amount) return null;
                        return (
                          <span
                            key={series.type}
                            style={{ height: `${(amount / bucket.total) * 100}%`, background: series.color }}
                          />
                        );
                      })}
                    </div>
                    <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-muted group-hover:text-ink group-focus:text-ink">
                      {bucket.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CashflowComparisonChart({
  forecastItems,
  actualItems,
}: {
  forecastItems: CashflowChartItem[];
  actualItems: CashflowChartItem[];
}) {
  const [granularity, setGranularity] = useState<ChartGranularity>("month");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const buckets = useMemo(() => {
    const grouped = new Map<string, {
      key: string;
      label: string;
      forecast: number;
      actual: number;
      forecastItems: CashflowChartItem[];
      actualItems: CashflowChartItem[];
    }>();
    const addItems = (source: CashflowChartItem[], field: "forecast" | "actual") => {
      for (const item of source) {
        const period = periodFor(item.date, granularity);
        const bucket = grouped.get(period.key) ?? {
          key: period.key,
          label: period.label,
          forecast: 0,
          actual: 0,
          forecastItems: [],
          actualItems: [],
        };
        bucket[field] += item.amount;
        bucket[field === "forecast" ? "forecastItems" : "actualItems"].push(item);
        grouped.set(period.key, bucket);
      }
    };
    addItems(forecastItems, "forecast");
    addItems(actualItems, "actual");
    return [...grouped.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [actualItems, forecastItems, granularity]);

  const maxTotal = Math.max(...buckets.flatMap((bucket) => [bucket.forecast, bucket.actual]), 1);
  const activeKey = hoveredKey ?? selectedKey;
  const activeBucket = buckets.find((bucket) => bucket.key === activeKey) ?? buckets[0] ?? null;
  const chartHeight = 210;
  const chartWidth = Math.max(680, buckets.length * (granularity === "day" ? 78 : 96));
  const contractComparisons = useMemo(() => {
    if (!activeBucket) return [];
    const compared = new Map<string, { key: string; code: string; title?: string; vendor?: string; forecast: number; actual: number }>();
    const add = (source: CashflowChartItem[], field: "forecast" | "actual") => {
      for (const item of source) {
        const key = item.contractId ?? `other:${item.category ?? item.type}`;
        const code = item.contractCode ?? item.category ?? (item.type === "other" ? "Phát sinh khác" : item.label);
        const row = compared.get(key) ?? {
          key, code, title: item.contractTitle, vendor: item.vendorName, forecast: 0, actual: 0,
        };
        row.title ??= item.contractTitle;
        row.vendor ??= item.vendorName;
        row[field] += item.amount;
        compared.set(key, row);
      }
    };
    add(activeBucket.forecastItems, "forecast");
    add(activeBucket.actualItems, "actual");
    return [...compared.values()].sort((a, b) => Math.max(b.forecast, b.actual) - Math.max(a.forecast, a.actual));
  }, [activeBucket]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-brand" /> Kế hoạch
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-good" /> Actual
          </span>
        </div>
        <div className="inline-flex rounded-md border border-grid overflow-hidden" aria-label="Khoảng thời gian biểu đồ so sánh">
          {(Object.keys(CHART_GRANULARITY_LABEL) as ChartGranularity[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setGranularity(option);
                setSelectedKey(null);
                setHoveredKey(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold border-r border-grid last:border-r-0 ${
                granularity === option ? "bg-brand text-white" : "bg-surface text-ink-2 hover:text-ink"
              }`}
              aria-pressed={granularity === option}
            >
              {CHART_GRANULARITY_LABEL[option]}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 max-h-[260px] overflow-y-auto rounded-md border border-grid bg-page px-3 py-2 text-xs">
        {activeBucket && (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold">{activeBucket.label}</span>
              <span
                className="money font-bold"
                style={{ color: activeBucket.actual > activeBucket.forecast ? "var(--critical)" : "var(--good-text)" }}
              >
                {activeBucket.actual > activeBucket.forecast ? "Vượt " : "Còn "}
                {fmtVND(Math.abs(activeBucket.forecast - activeBucket.actual))}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <span>Kế hoạch: <strong className="money">{fmtVND(activeBucket.forecast)}</strong></span>
              <span>Actual: <strong className="money">{fmtVND(activeBucket.actual)}</strong></span>
            </div>
            <div className="mt-3 overflow-x-auto border-t border-grid pt-2">
              <table className="w-full min-w-[560px]">
                <thead><tr className="text-left text-[10px] uppercase text-muted">
                  <th className="pb-1.5 font-semibold">Hợp đồng</th>
                  <th className="pb-1.5 text-right font-semibold">Kế hoạch</th>
                  <th className="pb-1.5 text-right font-semibold">Actual</th>
                  <th className="pb-1.5 text-right font-semibold">Chênh lệch</th>
                  <th className="pb-1.5 text-right font-semibold">Tỷ lệ</th>
                </tr></thead>
                <tbody>{contractComparisons.map((row) => {
                  const difference = row.forecast - row.actual;
                  const ratio = row.forecast > 0 ? row.actual / row.forecast * 100 : null;
                  return <tr key={row.key} className="border-t border-grid">
                    <td className="py-1.5 pr-3 text-ink-2">
                      <div className="font-semibold">{row.code}</div>
                      {row.title && <div className="max-w-[28rem] break-words text-[10px] leading-4 text-muted">{row.title}</div>}
                      {row.vendor && <div className="text-[10px] leading-4 text-muted">Nhà thầu: {row.vendor}</div>}
                    </td>
                    <td className="py-1.5 text-right money">{fmtVND(row.forecast)}</td>
                    <td className="py-1.5 text-right money">{fmtVND(row.actual)}</td>
                    <td className="py-1.5 text-right money font-semibold" style={{ color: difference < 0 ? "var(--critical)" : "var(--good-text)" }}>
                      {difference < 0 ? "Vượt " : "Còn "}{fmtVND(Math.abs(difference))}
                    </td>
                    <td className="py-1.5 text-right money text-muted">{ratio == null ? "—" : `${ratio.toFixed(1)}%`}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="flex" style={{ width: chartWidth }}>
          <div className="relative w-20 shrink-0 text-[10px] text-muted money" style={{ height: chartHeight + 32 }}>
            <span className="absolute right-3 top-0 -translate-y-1/2">{fmtVND(maxTotal)}</span>
            <span className="absolute right-3 top-1/2 -translate-y-1/2">{fmtVND(Math.round(maxTotal / 2))}</span>
            <span className="absolute right-3 bottom-7">0₫</span>
          </div>
          <div className="relative flex-1" style={{ height: chartHeight + 32 }}>
            <div className="absolute inset-x-0 top-0 border-t border-grid" />
            <div className="absolute inset-x-0 top-1/2 border-t border-grid" />
            <div className="absolute inset-x-0 bottom-8 border-t border-baseline" />
            <div className="absolute inset-0 bottom-8 flex items-end justify-around gap-3 px-2">
              {buckets.map((bucket) => (
                <button
                  key={bucket.key}
                  type="button"
                  onClick={() => setSelectedKey((current) => current === bucket.key ? null : bucket.key)}
                  onMouseEnter={() => setHoveredKey(bucket.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onFocus={() => setHoveredKey(bucket.key)}
                  onBlur={() => setHoveredKey(null)}
                  aria-pressed={selectedKey === bucket.key}
                  aria-label={`${bucket.label}: kế hoạch ${fmtVND(bucket.forecast)}, actual ${fmtVND(bucket.actual)}`}
                  className={`group relative flex h-full min-w-12 flex-1 items-end justify-center gap-1 outline-none ${
                    selectedKey === bucket.key ? "rounded-sm ring-2 ring-brand ring-offset-2 ring-offset-surface" : ""
                  }`}
                >
                  {bucket.forecast > 0 && (
                    <span
                      className="money pointer-events-none absolute left-[27%] -translate-x-1/2 whitespace-nowrap text-[9px] font-semibold text-brand"
                      style={{ bottom: Math.max((bucket.forecast / maxTotal) * (chartHeight - 18), 2) + 3 }}
                    >
                      {formatChartAmount(bucket.forecast)}
                    </span>
                  )}
                  {bucket.actual > 0 && (
                    <span
                      className="money pointer-events-none absolute left-[73%] -translate-x-1/2 whitespace-nowrap text-[9px] font-semibold text-good"
                      style={{ bottom: Math.max((bucket.actual / maxTotal) * (chartHeight - 18), 2) + 3 }}
                    >
                      {formatChartAmount(bucket.actual)}
                    </span>
                  )}
                  <span
                    className="w-[42%] max-w-6 rounded-t-[3px] bg-brand transition-[filter] group-hover:brightness-110"
                    style={{ height: Math.max((bucket.forecast / maxTotal) * (chartHeight - 18), bucket.forecast ? 2 : 0) }}
                  />
                  <span
                    className="w-[42%] max-w-6 rounded-t-[3px] bg-good transition-[filter] group-hover:brightness-110"
                    style={{ height: Math.max((bucket.actual / maxTotal) * (chartHeight - 18), bucket.actual ? 2 : 0) }}
                  />
                  <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-muted group-hover:text-ink group-focus:text-ink">
                    {bucket.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CashflowChartTabs({
  forecastItems,
  actualItems,
  remaining,
  forecastUndated,
  actualUndated,
}: {
  forecastItems: CashflowChartItem[];
  actualItems: CashflowChartItem[];
  forecastUndated: { count: number; total: number };
  actualUndated: { count: number; total: number };
  remaining: { items: CashflowChartItem[]; undated: Pick<ForecastLineItem, "label" | "amount" | "contractTitle">[] };
}) {
  const [mode, setMode] = useState<"forecast" | "actual" | "comparison" | "remaining">("forecast");
  const activeItems = mode === "remaining" ? remaining.items : mode === "forecast" ? forecastItems : actualItems;
  const undated = mode === "forecast" ? forecastUndated : actualUndated;
  const scheduledTotal = remaining.items.reduce((sum, item) => sum + item.amount, 0);
  const unscheduledTotal = remaining.undated.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div>
      <div className="mb-4 inline-grid max-w-full grid-cols-2 overflow-hidden rounded-md border border-grid sm:grid-cols-[repeat(4,auto)]" role="tablist" aria-label="Loại dòng tiền">
        {([
          ["forecast", "Kế hoạch"],
          ["actual", "Actual"],
          ["comparison", "So sánh"],
          ["remaining", "Còn phải trả"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={`border-r border-grid px-4 py-2 text-xs font-semibold last:border-r-0 max-sm:even:border-r-0 max-sm:[&:nth-child(-n+2)]:border-b ${
              mode === value ? "bg-brand text-white" : "bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "remaining" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-grid pb-3 text-xs text-ink-2">
          <span>Còn phải trả <strong className="money ml-2 text-base text-ink">{fmtVND(scheduledTotal + unscheduledTotal)}</strong></span>
          <span>Đã có lịch <b className="money text-ink">{fmtVND(scheduledTotal)}</b></span>
          {remaining.undated.length > 0 && <span>Chưa có lịch <b className="money text-ink">{fmtVND(unscheduledTotal)}</b></span>}
        </div>
      )}
      {mode === "comparison" ? (
        <CashflowComparisonChart forecastItems={forecastItems} actualItems={actualItems} />
      ) : activeItems.length > 0 ? (
        <CashflowAllocationChart key={mode} items={activeItems} />
      ) : (
        <div className="py-8 text-center text-sm text-muted">
          {mode === "remaining"
            ? remaining.undated.length ? "Chưa có khoản cần trả nào được lên lịch" : "Không còn khoản nào phải thanh toán"
            : mode === "actual" ? "Chưa có giao dịch actual có ngày thanh toán" : "Chưa có khoản chi nào để dự báo"}
        </div>
      )}

      {mode === "remaining" && remaining.undated.length > 0 && (
        <details className="mt-3 border-t border-grid pt-3 text-xs">
          <summary className="cursor-pointer font-semibold">Chưa có ngày thanh toán ({remaining.undated.length})</summary>
          <ul className="mt-2 max-h-48 divide-y divide-grid overflow-y-auto">
            {remaining.undated.map((item, index) => (
              <li key={index} className="flex justify-between gap-3 py-2">
                <CashflowItemName item={item} />
                <span className="money whitespace-nowrap font-semibold">{fmtVND(item.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {(mode === "forecast" || mode === "actual") && undated.count > 0 && (
        <div className="mt-3 border-t border-grid pt-3 text-xs text-muted">
          {undated.count} khoản {mode === "actual" ? "actual chưa có ngày thực chi" : "kế hoạch chưa có ngày dự kiến"} nên chưa đặt lên biểu đồ ·{" "}
          <span className="money font-semibold text-ink-2">{fmtVND(undated.total)}</span>
        </div>
      )}
      {mode === "comparison" && (forecastUndated.count > 0 || actualUndated.count > 0) && (
        <div className="mt-3 border-t border-grid pt-3 text-xs text-muted">
          Chưa đưa lên biểu đồ: kế hoạch {forecastUndated.count} khoản ·{" "}
          <span className="money">{fmtVND(forecastUndated.total)}</span>; actual {actualUndated.count} khoản ·{" "}
          <span className="money">{fmtVND(actualUndated.total)}</span> do chưa có ngày.
        </div>
      )}
    </div>
  );
}

const FORECAST_TYPE_LABEL: Record<string, string> = {
  contractor: "🏗️ Dòng tiền 1 — Hợp đồng",
  materials: "🧱 Dòng tiền 2 — Vật tư hoàn thiện",
  interior: "🪑 Dòng tiền 3 — Nội thất",
  equipment: "🔌 Dòng tiền 4 — Thiết bị điện tử",
  other: "💸 Dòng tiền 5 — Chi phí phát sinh khác",
};
const FORECAST_TYPE_ORDER = ["contractor", "materials", "interior", "equipment", "other"];

function ForecastItemLine({ it }: { it: ForecastLineItem }) {
  return (
    <span className="pl-2">
      {it.label}: <span className="money font-semibold">{fmtVND(it.amount)}</span>
      {it.isEstimated && <span className="text-muted italic"> (dự kiến)</span>}
    </span>
  );
}

/** Các dòng nhiều item được gộp thêm 1 lớp theo nhóm để forecast dễ scan. */
function ForecastItemsByCategory({ items }: { items: ForecastLineItem[] }) {
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const categories = [...new Set(items.map((i) => i.category ?? "Khác"))];

  return (
    <div className="flex flex-col gap-1">
      {categories.map((c) => {
        const group = items.filter((i) => (i.category ?? "Khác") === c);
        const subtotal = group.reduce((s, i) => s + i.amount, 0);
        const open = openCategory === c;
        return (
          <div key={c}>
            <button
              type="button"
              onClick={() => setOpenCategory(open ? null : c)}
              className="text-xs font-medium text-ink-2 flex items-center gap-1.5 hover:text-ink"
            >
              <span>{c}</span>
              <span className="money font-semibold">{fmtVND(subtotal)}</span>
              <span className="text-muted">({group.length})</span>
              <span className="text-muted">{open ? "▲" : "▼"}</span>
            </button>
            {open && (
              <div className="mt-1 mb-1 pl-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2 border-l-2 border-grid">
                {group.map((it, i) => (
                  <ForecastItemLine key={i} it={it} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Nhóm các khoản chi trong 1 tháng theo loại (hợp đồng/CĐT mua/vật tư) — mỗi nhóm gập lại mặc định, bấm để xem chi tiết */
export function ForecastMonthGroups({ items }: { items: ForecastLineItem[] }) {
  const [openType, setOpenType] = useState<string | null>(null);
  const types = FORECAST_TYPE_ORDER.filter((t) => items.some((i) => i.type === t));

  return (
    <div className="ml-[76px] flex flex-col gap-1">
      {types.map((t) => {
        const group = items.filter((i) => i.type === t);
        const subtotal = group.reduce((s, i) => s + i.amount, 0);
        const open = openType === t;
        return (
          <div key={t}>
            <button
              type="button"
              onClick={() => setOpenType(open ? null : t)}
              className="text-xs font-medium text-ink-2 flex items-center gap-1.5 hover:text-ink"
            >
              <span>{FORECAST_TYPE_LABEL[t]}</span>
              <span className="money font-semibold">{fmtVND(subtotal)}</span>
              <span className="text-muted">({group.length})</span>
              <span className="text-muted">{open ? "▲" : "▼"}</span>
            </button>
            {open && (
              <div className="mt-1 mb-1 pl-4 border-l-2 border-grid">
                {["materials", "interior", "equipment"].includes(t) ? (
                  <ForecastItemsByCategory items={group} />
                ) : (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
                    {group.map((it, i) => (
                      <ForecastItemLine key={i} it={it} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function UpdatePurchaseForm({
  itemId,
  currentStatus,
  plannedCost,
}: {
  itemId: string;
  currentStatus: string;
  plannedCost: number;
}) {
  return (
    <ModalButton label="Cập nhật" title="Cập nhật hạng mục" variant="default">
      {(close) => (
        <form action={async (fd) => { await updatePurchase(itemId, fd); close(); }} className="space-y-3">
          <Field label="Trạng thái">
            <Select name="status" defaultValue={currentStatus}>{opts(PURCHASE_STATUS)}</Select>
          </Field>
          <Field label="Chi phí thực tế (VND)">
            <Input name="actualCost" inputMode="numeric" defaultValue={String(plannedCost)} />
          </Field>
          <div className="pt-2"><Button type="submit" variant="primary" className="w-full">Lưu</Button></div>
        </form>
      )}
    </ModalButton>
  );
}

export function CreateOtherExpenseForm({ projectId }: { projectId: string }) {
  const [category, setCategory] = useState("LEGAL_PERMIT");
  return (
    <ModalButton label="+ Chi phí phát sinh" title="Thêm chi phí phát sinh khác">
      {(close) => (
        <form action={async (fd) => { await createOtherExpense(projectId, fd); close(); }} className="space-y-3">
          <Field label="Danh mục *">
            <Select name="category" required value={category} onChange={(e) => setCategory(e.target.value)}>
              {opts(OTHER_EXPENSE_CATEGORY)}
            </Select>
          </Field>
          {category === "OTHER" && (
            <Field label="Tên danh mục tự đặt">
              <Input name="categoryLabel" placeholder="VD: Phí thuê máy phát điện" />
            </Field>
          )}
          <Field label="Nội dung *"><Input name="title" required placeholder="Bồi dưỡng đội thợ ép cọc" /></Field>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Chi phí dự kiến (VND) *"><Input name="plannedCost" required inputMode="numeric" /></Field>
            <Field label="Ngày dự kiến chi"><Input name="expenseDate" type="date" /></Field>
          </div>
          <Field label="Ghi chú"><Input name="note" /></Field>
          <div className="pt-2"><Button type="submit" variant="primary" className="w-full">Lưu</Button></div>
        </form>
      )}
    </ModalButton>
  );
}

export type OtherExpenseEditRow = {
  id: string;
  category: string;
  categoryLabel: string | null;
  title: string;
  plannedCost: number;
  actualCost: number | null;
  expenseDate: string | null;
  status: string;
  paidFromAccountId: string | null;
  note: string | null;
};

type BankAccountOption = {
  id: string;
  nickname: string;
  bankName: string;
  accountNumber: string;
};

export function UpdateOtherExpenseForm({
  item,
  bankAccounts,
}: {
  item: OtherExpenseEditRow;
  bankAccounts: BankAccountOption[];
}) {
  const [category, setCategory] = useState(item.category);
  return (
    <ModalButton label="Sửa" title="Cập nhật chi phí phát sinh" variant="default">
      {(close) => (
        <form action={async (fd) => { await updateOtherExpense(item.id, fd); close(); }} className="space-y-3">
          <Field label="Danh mục *">
            <Select name="category" required value={category} onChange={(e) => setCategory(e.target.value)}>
              {opts(OTHER_EXPENSE_CATEGORY)}
            </Select>
          </Field>
          {category === "OTHER" && (
            <Field label="Tên danh mục tự đặt">
              <Input name="categoryLabel" defaultValue={item.categoryLabel ?? ""} placeholder="VD: Phí thuê máy phát điện" />
            </Field>
          )}
          <Field label="Nội dung *"><Input name="title" required defaultValue={item.title} /></Field>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Chi phí dự kiến (VND) *">
              <Input name="plannedCost" required inputMode="numeric" defaultValue={String(item.plannedCost)} />
            </Field>
            <Field label="Ngày dự kiến/thực tế chi">
              <Input name="expenseDate" type="date" defaultValue={item.expenseDate ? item.expenseDate.slice(0, 10) : ""} />
            </Field>
          </div>
          <Field label="Ghi chú"><Input name="note" defaultValue={item.note ?? ""} /></Field>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Trạng thái">
              <Select name="status" defaultValue={item.status}>{opts(OTHER_EXPENSE_STATUS)}</Select>
            </Field>
            <Field label="Chi phí thực tế (VND)">
              <Input name="actualCost" inputMode="numeric" defaultValue={item.actualCost != null ? String(item.actualCost) : ""} />
            </Field>
          </div>
          <Field label="Tài khoản chi trả">
            <Select name="paidFromAccountId" defaultValue={item.paidFromAccountId ?? ""}>
              <option value="">Chưa chọn tài khoản</option>
              {bankAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nickname} — {a.bankName} · {a.accountNumber}
                </option>
              ))}
            </Select>
          </Field>
          <div className="pt-2 flex gap-2">
            <Button type="submit" variant="primary" className="w-full">Lưu</Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                if (confirm(`Xóa chi phí "${item.title}"?`)) { deleteOtherExpense(item.id); close(); }
              }}
            >
              Xóa
            </Button>
          </div>
        </form>
      )}
    </ModalButton>
  );
}
