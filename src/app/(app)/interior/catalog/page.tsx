import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { InteriorTabs } from "../InteriorTabs";
import { InteriorCatalogBrowser, type InteriorCatalogRow } from "./InteriorCatalogBrowser";

export const dynamic = "force-dynamic";

type InteriorCatalogItem = {
  id: string;
  sourceRowId: number;
  floor: string;
  space: string;
  boqCode: string | null;
  itemName: string;
  dimensions: string | null;
  materialConfig: string | null;
  unit: string | null;
  quantity: unknown;
  catNghiUnitPrice: unknown;
  catNghiAmount: unknown;
  benchmarkCode: string | null;
  webLowPrice: unknown;
  webHighPrice: unknown;
  webUnit: string | null;
  webMidPrice: unknown;
  varianceVsMid: unknown;
  varianceVsMarketHigh: unknown;
  savingsToMarketHigh: unknown;
  assessment: string | null;
  confidence: string | null;
  comparisonNote: string | null;
  source1Name: string | null;
  source1Url: string | null;
  source2Name: string | null;
  source2Url: string | null;
  action: string | null;
};

const toNumber = (value: unknown) => (value == null ? null : Number(value));

export default async function InteriorCatalogPage() {
  await requireUser();

  const items = await prisma.$queryRaw<InteriorCatalogItem[]>`
    SELECT
      iri.id,
      iri."sourceRowId",
      iri.floor,
      iri.space,
      iri."boqCode",
      iri."itemName",
      iri.dimensions,
      iri."materialConfig",
      iri.unit,
      iri.quantity,
      iri."catNghiUnitPrice",
      iri."catNghiAmount",
      iri."benchmarkCode",
      iri."webLowPrice",
      iri."webHighPrice",
      iri."webUnit",
      iri."webMidPrice",
      iri."varianceVsMid",
      iri."varianceVsMarketHigh",
      iri."savingsToMarketHigh",
      iri.assessment,
      iri.confidence,
      iri."comparisonNote",
      COALESCE(iri."source1Name", ibs."source1Name") AS "source1Name",
      COALESCE(iri."source1Url", ibs."source1Url") AS "source1Url",
      COALESCE(iri."source2Name", ibs."source2Name") AS "source2Name",
      COALESCE(iri."source2Url", ibs."source2Url") AS "source2Url",
      iri.action
    FROM "InteriorReferenceItem" iri
    LEFT JOIN "InteriorBenchmarkSource" ibs ON ibs.code = iri."benchmarkCode"
    WHERE iri.active = true
    ORDER BY iri."sourceRowId" ASC
  `;

  const rows: InteriorCatalogRow[] = items.map((item) => ({
    ...item,
    quantity: toNumber(item.quantity),
    catNghiUnitPrice: toNumber(item.catNghiUnitPrice),
    catNghiAmount: Number(item.catNghiAmount),
    webLowPrice: toNumber(item.webLowPrice),
    webHighPrice: toNumber(item.webHighPrice),
    webMidPrice: toNumber(item.webMidPrice),
    varianceVsMid: toNumber(item.varianceVsMid),
    varianceVsMarketHigh: toNumber(item.varianceVsMarketHigh),
    savingsToMarketHigh: toNumber(item.savingsToMarketHigh),
  }));

  return (
    <div className="space-y-3">
      <InteriorTabs />
      <header className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-bold">📖 Danh mục nội thất tham khảo</h1>
        <span className="text-ink-2 text-[13px]">
          {items.length} dòng Cát Nghi, so sánh giá web tham khảo
        </span>
      </header>
      <InteriorCatalogBrowser items={rows} />
    </div>
  );
}
