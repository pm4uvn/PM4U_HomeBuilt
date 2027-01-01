"use client";

import { useMemo, useState } from "react";
import { Card, EmptyState, Input, Select, Tag } from "@/components/ui";
import { fmtVND } from "@/lib/format";

export type InteriorCatalogRow = {
  id: string;
  sourceRowId: number;
  floor: string;
  space: string;
  boqCode: string | null;
  itemName: string;
  dimensions: string | null;
  materialConfig: string | null;
  unit: string | null;
  quantity: number | null;
  catNghiUnitPrice: number | null;
  catNghiAmount: number;
  benchmarkCode: string | null;
  webLowPrice: number | null;
  webHighPrice: number | null;
  webUnit: string | null;
  webMidPrice: number | null;
  varianceVsMid: number | null;
  varianceVsMarketHigh: number | null;
  savingsToMarketHigh: number | null;
  assessment: string | null;
  confidence: string | null;
  comparisonNote: string | null;
  source1Name: string | null;
  source1Url: string | null;
  source2Name: string | null;
  source2Url: string | null;
  action: string | null;
};

const assessmentSeverity = (value: string | null) => {
  if (value === "CAO >10%") return "critical";
  if (value === "CAO NHẸ" || value === "CẦN BÁO GIÁ ĐỐI CHỨNG") return "warning";
  return "good";
};

const pct = (value: number | null) => {
  if (value == null) return "—";
  return `${value > 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;
};

function uniq(values: Array<string | null>) {
  return [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b));
}

export function InteriorCatalogBrowser({ items }: { items: InteriorCatalogRow[] }) {
  const [query, setQuery] = useState("");
  const [floor, setFloor] = useState("");
  const [space, setSpace] = useState("");
  const [assessment, setAssessment] = useState("");
  const [confidence, setConfidence] = useState("");
  const [benchmark, setBenchmark] = useState("");

  const floors = useMemo(() => uniq(items.map((item) => item.floor)), [items]);
  const spaces = useMemo(
    () => uniq(items.filter((item) => !floor || item.floor === floor).map((item) => item.space)),
    [items, floor],
  );
  const assessments = useMemo(() => uniq(items.map((item) => item.assessment)), [items]);
  const confidences = useMemo(() => uniq(items.map((item) => item.confidence)), [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (floor && item.floor !== floor) return false;
      if (space && item.space !== space) return false;
      if (assessment && item.assessment !== assessment) return false;
      if (confidence && item.confidence !== confidence) return false;
      if (benchmark === "yes" && !item.benchmarkCode) return false;
      if (benchmark === "no" && item.benchmarkCode) return false;
      if (!q) return true;
      return [item.boqCode, item.itemName, item.dimensions, item.materialConfig, item.comparisonNote, item.action]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [assessment, benchmark, confidence, floor, items, query, space]);

  const total = filtered.reduce((sum, item) => sum + item.catNghiAmount, 0);
  const benchmarked = filtered.filter((item) => item.benchmarkCode).length;
  const high = filtered.filter((item) => item.assessment === "CAO >10%").length;
  const lightHigh = filtered.filter((item) => item.assessment === "CAO NHẸ").length;
  const savings = filtered.reduce((sum, item) => sum + (item.savingsToMarketHigh ?? 0), 0);
  const groups = [...new Set(filtered.map((item) => `${item.floor}|||${item.space}`))].map((key) => {
    const [groupFloor, groupSpace] = key.split("|||");
    const rows = filtered.filter((item) => item.floor === groupFloor && item.space === groupSpace);
    return {
      floor: groupFloor,
      space: groupSpace,
      rows,
      subtotal: rows.reduce((sum, item) => sum + item.catNghiAmount, 0),
    };
  });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-5 gap-3 max-xl:grid-cols-3 max-lg:grid-cols-2 max-sm:grid-cols-1">
        <Card title="Tổng Cát Nghi">
          <p className="text-lg font-bold money">{fmtVND(total)}</p>
        </Card>
        <Card title="Có benchmark web">
          <p className="text-lg font-bold">{benchmarked} / {filtered.length}</p>
        </Card>
        <Card title="Cao hơn >10%">
          <p className="text-lg font-bold" style={{ color: high ? "var(--critical)" : undefined }}>{high}</p>
        </Card>
        <Card title="Cao nhẹ">
          <p className="text-lg font-bold">{lightHigh}</p>
        </Card>
        <Card title="Tiềm năng giảm">
          <p className="text-lg font-bold money" style={{ color: savings ? "var(--good-text)" : undefined }}>
            {fmtVND(savings)}
          </p>
          <p className="text-xs text-muted mt-1">về trần giá web</p>
        </Card>
      </div>

      <Card>
        <div className="grid grid-cols-[minmax(220px,1.4fr)_repeat(5,minmax(120px,1fr))] gap-2 max-xl:grid-cols-3 max-md:grid-cols-1">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm hạng mục, vật liệu, action..." />
          <Select value={floor} onChange={(e) => { setFloor(e.target.value); setSpace(""); }}>
            <option value="">Tất cả tầng</option>
            {floors.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select value={space} onChange={(e) => setSpace(e.target.value)}>
            <option value="">Tất cả không gian</option>
            {spaces.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select value={assessment} onChange={(e) => setAssessment(e.target.value)}>
            <option value="">Tất cả đánh giá</option>
            {assessments.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select value={confidence} onChange={(e) => setConfidence(e.target.value)}>
            <option value="">Tất cả độ tin cậy</option>
            {confidences.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select value={benchmark} onChange={(e) => setBenchmark(e.target.value)}>
            <option value="">Tất cả benchmark</option>
            <option value="yes">Có benchmark web</option>
            <option value="no">Chưa có benchmark</option>
          </Select>
        </div>
        <div className="mt-2 text-xs text-muted">
          Đang hiển thị <b className="text-ink-2">{filtered.length}</b> / {items.length} dòng
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState title="Không có hạng mục phù hợp bộ lọc" /></Card>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => (
            <Card key={`${group.floor}-${group.space}`} title={`${group.floor} — ${group.space}`}>
              <div className="mb-2 flex justify-end text-xs text-muted money">
                {fmtVND(group.subtotal)} · {group.rows.length} hạng mục
              </div>
              <div className="space-y-2">
                {group.rows.map((item) => (
                  <div key={item.id} className="border border-grid rounded-lg px-3 py-2">
                    <div className="grid grid-cols-[minmax(0,1fr)_120px_170px_110px_150px] gap-3 items-start max-lg:grid-cols-1">
                      <div className="min-w-0">
                        <div className="font-semibold text-[13.5px] leading-snug">
                          {item.boqCode ? `${item.boqCode} · ` : ""}{item.itemName}
                        </div>
                        <div className="text-xs text-ink-2 leading-snug">
                          {item.dimensions && item.dimensions !== "-" ? `${item.dimensions} · ` : ""}
                          {item.materialConfig}
                        </div>
                        {item.comparisonNote && <div className="text-xs text-muted mt-0.5 leading-snug">{item.comparisonNote}</div>}
                      </div>

                      <div className="text-right max-lg:text-left">
                        <div className="text-[11px] uppercase tracking-wide text-muted">Cát Nghi</div>
                        <div className="money font-bold">{fmtVND(item.catNghiAmount)}</div>
                        <div className="text-xs text-muted">
                          {item.quantity ? `${item.quantity} ${item.unit ?? ""}` : item.unit ?? ""}
                          {item.catNghiUnitPrice ? ` × ${fmtVND(item.catNghiUnitPrice)}` : ""}
                        </div>
                      </div>

                      <div className="text-right max-lg:text-left">
                        <div className="text-[11px] uppercase tracking-wide text-muted">Giá web</div>
                        {item.webLowPrice != null && item.webHighPrice != null ? (
                          <>
                            <div className="money font-semibold">{fmtVND(item.webLowPrice)} - {fmtVND(item.webHighPrice)}</div>
                            <div className="text-xs text-muted">Mid {item.webMidPrice ? fmtVND(item.webMidPrice) : "—"} / {item.webUnit ?? "ĐVT"}</div>
                          </>
                        ) : (
                          <div className="text-muted">—</div>
                        )}
                      </div>

                      <div>
                        <div className="text-[11px] uppercase tracking-wide text-muted">Lệch</div>
                        <div className="text-xs text-ink-2">Mid: {pct(item.varianceVsMid)}</div>
                        <div className="text-xs text-ink-2">Trần: {pct(item.varianceVsMarketHigh)}</div>
                      </div>

                      <div className="flex flex-col items-start gap-1">
                        <Tag sev={assessmentSeverity(item.assessment)}>{item.assessment ?? "Chưa đánh giá"}</Tag>
                        {item.confidence && <span className="text-xs text-muted">Tin cậy: {item.confidence}</span>}
                        {(item.savingsToMarketHigh ?? 0) > 0 && (
                          <span className="text-xs money" style={{ color: "var(--good-text)" }}>Có thể giảm {fmtVND(item.savingsToMarketHigh ?? 0)}</span>
                        )}
                      </div>
                    </div>

                    {(item.source1Name || item.source2Name || item.action) && (
                      <div className="mt-2 pt-2 border-t border-grid text-xs text-muted flex flex-wrap gap-x-3 gap-y-1">
                        {item.source1Url ? <a className="hover:underline" href={item.source1Url} target="_blank">Nguồn 1: {item.source1Name}</a> : item.source1Name}
                        {item.source2Url ? <a className="hover:underline" href={item.source2Url} target="_blank">Nguồn 2: {item.source2Name}</a> : item.source2Name}
                        {item.action && <span className="font-semibold text-ink-2">Action: {item.action}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
