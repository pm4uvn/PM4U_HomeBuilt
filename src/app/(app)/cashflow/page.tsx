import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDefaultProject } from "@/services/dashboard.service";
import { getActualCashflow, getMonthlyForecast } from "@/services/cashflow-forecast.service";
import { computeStageGrossAmount } from "@/lib/payment-calc";
import { Card, EmptyState, StatusPill } from "@/components/ui";
import { fmtDate, fmtTr, fmtVND as formatVND } from "@/lib/format";
import { CONTRACT_CATEGORY, OTHER_EXPENSE_STATUS, PAYMENT_STATUS } from "@/lib/labels";
import { CashflowChartTabs, CreateOtherExpenseForm, UpdateOtherExpenseForm } from "./forms";

export const dynamic = "force-dynamic";

const categoryOrder = ["DESIGN", "ROUGH", "FINISHING", "INTERIOR", "ELECTRONICS", "OTHER"];
const categoryColor: Record<string, string> = {
  DESIGN: "#7c3aed", ROUGH: "var(--warning)", FINISHING: "var(--series-1)",
  INTERIOR: "var(--good)", ELECTRONICS: "var(--serious)", OTHER: "var(--text-muted)",
};
const paymentSeverity: Record<string, "good" | "warning" | "serious" | "critical" | "neutral"> = {
  PAID: "good", PARTIAL: "warning", DUE: "serious", OVERDUE: "critical", PLANNED: "neutral",
};

const fmtVND = (amount: number) => formatVND(Math.round(amount));

function PaymentColumns({ expenses = false }: { expenses?: boolean }) {
  return <>
    <colgroup>
      <col />
      <col className="w-40" />
      <col className="w-40" />
      <col className="w-28" />
      <col className={expenses ? "w-28" : "w-40"} />
      {expenses && <col className="w-20" />}
    </colgroup>
    <thead>
      <tr className="border-b border-grid bg-page/50 text-left text-xs text-ink-2">
        <th scope="col" className="px-3 py-2 font-semibold">{expenses ? "Khoản chi" : "Đợt thanh toán"}</th>
        <th scope="col" className="px-3 py-2 text-right font-semibold">Kế hoạch</th>
        <th scope="col" className="px-3 py-2 text-right font-semibold">Đã trả</th>
        <th scope="col" className="px-3 py-2 text-center font-semibold">Ngày</th>
        <th scope="col" className="px-3 py-2 font-semibold">Trạng thái</th>
        {expenses && <th scope="col" className="px-3 py-2 text-right font-semibold">Thao tác</th>}
      </tr>
    </thead>
  </>;
}

export default async function CashflowPage() {
  await requireUser();
  const project = await getDefaultProject();
  if (!project) return <Card><EmptyState title="Chưa có dự án" sub="Tạo dự án ở trang Hợp đồng trước" /></Card>;

  const [stages, otherExpenses, bankAccounts, forecast, actualCashflow] = await Promise.all([
    prisma.paymentStage.findMany({
      where: { contract: { projectId: project.id } },
      include: { contract: { include: { vendor: true } }, paidFromAccount: true, triggerMilestone: true },
      orderBy: [{ contract: { category: "asc" } }, { status: "asc" }, { dueDate: "asc" }],
    }),
    prisma.otherExpense.findMany({
      where: { projectId: project.id },
      select: {
        id: true, category: true, categoryLabel: true, title: true, expenseDate: true,
        plannedCost: true, actualCost: true, status: true, paidFromAccountId: true, note: true,
      },
      orderBy: [{ status: "asc" }, { expenseDate: "asc" }],
    }),
    prisma.bankAccount.findMany({
      where: { projectId: project.id },
      select: { id: true, nickname: true, bankName: true, accountNumber: true },
      orderBy: { createdAt: "asc" },
    }),
    getMonthlyForecast(project.id),
    getActualCashflow(project.id),
  ]);

  const stageGross = (stage: (typeof stages)[number]) => computeStageGrossAmount({
    contractValue: Number(stage.contract.contractValue), vatRate: Number(stage.contract.vatRate),
    retentionPct: Number(stage.contract.retentionPct), percent: Number(stage.percent), isFinal: stage.isFinal,
  });
  const groups = categoryOrder.map((category) => {
    const categoryStages = stages.filter((stage) => (stage.contract.category ?? "OTHER") === category);
    const contracts = [...new Set(categoryStages.map((stage) => stage.contractId))].map((contractId) => {
      const contractStages = categoryStages.filter((stage) => stage.contractId === contractId)
        .sort((a, b) => a.stageNo - b.stageNo);
      // Round once per contract so fractional dong from stage percentages don't accumulate.
      const estimated = Math.round(contractStages.reduce((sum, stage) => sum + stageGross(stage), 0));
      const actual = contractStages.reduce((sum, stage) => sum + Number(stage.paidAmount ?? 0), 0);
      return { contract: contractStages[0].contract, stages: contractStages, estimated, actual, remaining: estimated - actual };
    });
    const estimated = contracts.reduce((sum, contract) => sum + contract.estimated, 0);
    const actual = contracts.reduce((sum, contract) => sum + contract.actual, 0);
    return { category, stages: categoryStages, contracts, contractCount: contracts.length,
      estimated, actual, remaining: estimated - actual };
  }).filter((group) => group.contractCount > 0);
  const totalEstimated = groups.reduce((sum, group) => sum + group.estimated, 0);
  const totalActual = groups.reduce((sum, group) => sum + group.actual, 0);
  const otherEstimated = otherExpenses.reduce((sum, expense) => sum + Number(expense.plannedCost ?? expense.actualCost ?? 0), 0);
  const otherActual = otherExpenses.reduce(
    (sum, expense) => sum + (expense.status === "PAID" ? Number(expense.actualCost ?? 0) : 0), 0,
  );
  const otherRemaining = otherEstimated - otherActual;
  const grandEstimated = totalEstimated + otherEstimated;
  const grandActual = totalActual + otherActual;
  const totalRemaining = grandEstimated - grandActual;
  const actualUndatedTotal = actualCashflow.undated.reduce((sum, item) => sum + item.amount, 0);
  const forecastUndatedTotal = forecast.undated.reduce((sum, item) => sum + item.amount, 0);

  return <div className="space-y-3">
    <header className="flex items-center gap-3 flex-wrap">
      <h1 className="text-xl font-bold">💰 Dòng tiền & Ngân sách</h1>
      <span className="text-sm text-muted">Hợp đồng theo loại và chi phí phát sinh khác</span>
      <div className="ml-auto"><CreateOtherExpenseForm projectId={project.id} /></div>
    </header>

    <div className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
      <Card title="Tổng kế hoạch"><div className="text-xl font-bold money">{fmtTr(grandEstimated)}</div><div className="mt-1 text-xs text-muted">Hợp đồng và phát sinh khác</div></Card>
      <Card title="Actual đã thanh toán"><div className="text-xl font-bold money">{fmtTr(grandActual)}</div><div className="mt-1 text-xs text-muted">Giao dịch hợp đồng và phát sinh đã chi</div></Card>
      <Card title="Còn phải thanh toán"><div className="text-xl font-bold money" style={{ color: totalRemaining < 0 ? "var(--critical)" : "var(--good-text)" }}>{fmtTr(Math.abs(totalRemaining))}{totalRemaining < 0 ? " vượt" : ""}</div><div className="mt-1 text-xs text-muted">Kế hoạch trừ actual</div></Card>
    </div>

    <div className="grid grid-cols-6 gap-3 max-xl:grid-cols-3 max-md:grid-cols-2 max-sm:grid-cols-1">
      {groups.map((group) => {
        const progress = group.estimated > 0 ? group.actual / group.estimated * 100 : 0;
        return <a key={group.category} href={`#cashflow-${group.category.toLowerCase()}`} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-brand" title="Xem chi tiết dòng tiền">
          <Card className="h-full transition-colors group-hover:border-brand">
            <div className="mb-3 text-[12px] font-semibold uppercase text-muted">{CONTRACT_CATEGORY[group.category] ?? group.category}</div>
            <div className="text-lg font-bold money">{fmtVND(group.actual)}</div>
            <div className="mt-1 text-xs text-muted money">Kế hoạch {fmtVND(group.estimated)}</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-sm bg-grid"><div className="h-full" style={{ width: `${Math.min(progress, 100)}%`, background: categoryColor[group.category] }} /></div>
            <div className="mt-1 text-xs text-muted">{group.contractCount} HĐ · {progress.toFixed(1)}% đã chi · <span className="text-brand">Xem chi tiết</span></div>
          </Card>
        </a>;
      })}
      <a href="#cashflow-other-expenses" className="group rounded-xl focus-visible:outline-2 focus-visible:outline-brand" title="Xem chi tiết phát sinh khác">
        <Card className="h-full transition-colors group-hover:border-brand">
          <div className="mb-3 text-[12px] font-semibold uppercase text-muted">Phát sinh khác</div>
          <div className="text-lg font-bold money">{fmtVND(otherActual)}</div>
          <div className="mt-1 text-xs text-muted money">Kế hoạch {fmtVND(otherEstimated)}</div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-sm bg-grid"><div className="h-full bg-[var(--critical)]" style={{ width: `${otherEstimated > 0 ? Math.min(otherActual / otherEstimated * 100, 100) : 0}%` }} /></div>
          <div className="mt-1 text-xs text-muted">{otherExpenses.length} khoản · {otherEstimated > 0 ? (otherActual / otherEstimated * 100).toFixed(1) : "0.0"}% đã chi · <span className="text-brand">Xem chi tiết</span></div>
        </Card>
      </a>
    </div>

    <Card title="Biểu đồ dòng tiền theo loại hợp đồng">
      <CashflowChartTabs forecastItems={forecast.months.flatMap((month) => month.items)} actualItems={actualCashflow.items}
        remaining={forecast.remaining}
        forecastUndated={{ count: forecast.undated.length, total: forecastUndatedTotal }} actualUndated={{ count: actualCashflow.undated.length, total: actualUndatedTotal }} />
    </Card>

    <Card title="Chi tiết dòng tiền theo loại hợp đồng">
      {groups.length === 0 && otherExpenses.length === 0 ? <EmptyState title="Chưa có dòng tiền" sub="Thiết lập đợt thanh toán hợp đồng hoặc thêm chi phí phát sinh" /> : <div className="min-w-0 space-y-3">
        <div className="grid grid-cols-3 gap-3 rounded-md border border-grid bg-page p-3 max-sm:grid-cols-1">
          <div><div className="text-[10px] font-semibold uppercase text-muted">Tổng kế hoạch</div><div className="money mt-1 font-bold">{fmtVND(grandEstimated)}</div></div>
          <div><div className="text-[10px] font-semibold uppercase text-muted">Tổng actual</div><div className="money mt-1 font-bold">{fmtVND(grandActual)}</div></div>
          <div><div className="text-[10px] font-semibold uppercase text-muted">Tổng cần thanh toán</div><div className="money mt-1 font-bold" style={{ color: totalRemaining < 0 ? "var(--critical)" : "var(--good-text)" }}>{totalRemaining < 0 ? "Vượt " : ""}{fmtVND(Math.abs(totalRemaining))}</div></div>
        </div>
        {groups.map((group) => <details id={`cashflow-${group.category.toLowerCase()}`} key={group.category} className="scroll-mt-4 rounded-md border border-grid target:border-brand" open>
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-3">
            <span className="size-2.5 rounded-[2px]" style={{ background: categoryColor[group.category] }} />
            <strong>{CONTRACT_CATEGORY[group.category] ?? group.category}</strong>
            <span className="text-xs text-muted">{group.contractCount} hợp đồng · {group.stages.length} đợt</span>
            <span className="ml-auto text-right text-xs text-muted max-sm:w-full max-sm:text-left">
              Kế hoạch <span className="money font-semibold text-ink-2">{fmtVND(group.estimated)}</span>
              <span className="mx-1.5">·</span>Actual <span className="money font-semibold text-ink-2">{fmtVND(group.actual)}</span>
              <span className="mx-1.5">·</span>Cần trả <span className="money font-bold" style={{ color: group.remaining < 0 ? "var(--critical)" : "var(--good-text)" }}>{group.remaining < 0 ? "Vượt " : ""}{fmtVND(Math.abs(group.remaining))}</span>
            </span>
          </summary>
          <div className="space-y-2 border-t border-grid p-2">
            {group.contracts.map((contractGroup) => {
              const progress = contractGroup.estimated > 0 ? contractGroup.actual / contractGroup.estimated * 100 : 0;
              return <details key={contractGroup.contract.id} className="@container rounded-md border border-grid bg-surface" open>
                <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-2.5 @min-[880px]:grid-cols-[minmax(0,1fr)_auto_30rem]">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <Link href={`/contracts/${contractGroup.contract.id}`} className="font-semibold text-brand hover:underline">{contractGroup.contract.code}</Link>
                    <div className="text-xs text-muted">{contractGroup.contract.title} · {contractGroup.contract.vendor.name}</div>
                  </div>
                  <span className="money whitespace-nowrap text-xs text-muted">{contractGroup.stages.length} đợt · {progress.toFixed(1)}%</span>
                  <div className="col-span-full grid grid-cols-3 gap-2 text-right @min-[880px]:col-span-1 @max-[480px]:grid-cols-1 @max-[480px]:[&>div]:flex @max-[480px]:[&>div]:items-center @max-[480px]:[&>div]:justify-between">
                    <div><div className="text-[10px] uppercase text-muted">Kế hoạch</div><div className="money text-sm font-semibold">{fmtVND(contractGroup.estimated)}</div></div>
                    <div><div className="text-[10px] uppercase text-muted">Đã trả</div><div className="money text-sm font-semibold">{fmtVND(contractGroup.actual)}</div></div>
                    <div><div className="text-[10px] uppercase text-muted">Cần thanh toán</div><div className="money text-sm font-bold" style={{ color: contractGroup.remaining < 0 ? "var(--critical)" : "var(--good-text)" }}>{contractGroup.remaining < 0 ? "Vượt " : ""}{fmtVND(Math.abs(contractGroup.remaining))}</div></div>
                  </div>
                </summary>
                <div className="overflow-x-auto border-t border-grid"><table className="w-full min-w-[820px] table-fixed">
                  <PaymentColumns />
                  <tbody>{contractGroup.stages.map((stage) => <tr key={stage.id} className="border-b border-grid last:border-0 text-[13px]">
                    <td className="px-3 py-2 [overflow-wrap:anywhere]">
                      <span className="whitespace-nowrap font-semibold">Đợt {stage.stageNo}:</span>{" "}
                      {stage.name.replace(new RegExp("^[•\\s]*Đợt\\s+" + stage.stageNo + "\\s*:\\s*", "i"), "")}
                    </td>
                    <td className="px-3 py-2 text-right money whitespace-nowrap font-semibold">{fmtVND(stageGross(stage))}</td>
                    <td className="px-3 py-2 text-right money whitespace-nowrap">{fmtVND(Number(stage.paidAmount ?? 0))}</td>
                    <td className="px-3 py-2 text-center money whitespace-nowrap text-muted">{fmtDate(stage.paidDate ?? stage.dueDate)}</td>
                    <td className="px-3 py-2"><StatusPill status={paymentSeverity[stage.status] ?? "neutral"} label={PAYMENT_STATUS[stage.status]} /></td>
                  </tr>)}</tbody>
                </table></div>
              </details>;
            })}
          </div>
        </details>)}
        <details id="cashflow-other-expenses" className="scroll-mt-4 rounded-md border border-grid target:border-brand" open>
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-3">
            <span className="size-2.5 rounded-[2px] bg-[var(--critical)]" />
            <strong>Phát sinh khác</strong>
            <span className="text-xs text-muted">{otherExpenses.length} khoản</span>
            <span className="ml-auto text-right text-xs text-muted max-sm:w-full max-sm:text-left">
              Kế hoạch <span className="money font-semibold text-ink-2">{fmtVND(otherEstimated)}</span>
              <span className="mx-1.5">·</span>Actual <span className="money font-semibold text-ink-2">{fmtVND(otherActual)}</span>
              <span className="mx-1.5">·</span>Cần trả <span className="money font-bold" style={{ color: otherRemaining < 0 ? "var(--critical)" : "var(--good-text)" }}>{otherRemaining < 0 ? "Vượt " : ""}{fmtVND(Math.abs(otherRemaining))}</span>
            </span>
          </summary>
          <div className="mx-2 mb-2 overflow-x-auto rounded-md border border-grid"><table className="w-full min-w-[820px] table-fixed">
            <PaymentColumns expenses />
            <tbody>{otherExpenses.map((expense) => <tr key={expense.id} className="border-b border-grid last:border-0 text-[13px]">
              <td className="px-3 py-2 font-semibold [overflow-wrap:anywhere]">{expense.title}{expense.note && <div className="text-xs font-normal text-muted">{expense.note}</div>}</td>
              <td className="px-3 py-2 text-right money whitespace-nowrap">{fmtVND(Number(expense.plannedCost))}</td>
              <td className="px-3 py-2 text-right money whitespace-nowrap">{expense.actualCost == null ? "—" : fmtVND(Number(expense.actualCost))}</td>
              <td className="px-3 py-2 text-center money whitespace-nowrap text-muted">{fmtDate(expense.expenseDate)}</td>
              <td className="px-3 py-2">{OTHER_EXPENSE_STATUS[expense.status]}</td>
              <td className="py-2 pr-3 text-right"><UpdateOtherExpenseForm item={{
                id: expense.id,
                category: expense.category,
                categoryLabel: expense.categoryLabel,
                title: expense.title,
                plannedCost: Number(expense.plannedCost),
                actualCost: expense.actualCost == null ? null : Number(expense.actualCost),
                expenseDate: expense.expenseDate?.toISOString() ?? null,
                status: expense.status,
                paidFromAccountId: expense.paidFromAccountId,
                note: expense.note,
              }} bankAccounts={bankAccounts} /></td>
            </tr>)}</tbody>
          </table></div>
        </details>
      </div>}
    </Card>
  </div>;
}
