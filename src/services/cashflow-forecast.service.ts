/**
 * Dự báo dòng tiền theo tháng — dùng để lập kế hoạch tài chính trước,
 * không đợi milestone nghiệm thu chính thức mới biết cần bao nhiêu tiền tháng nào.
 * Ưu tiên hạn CHÍNH THỨC (PaymentStage.dueDate) nếu đã có; nếu chưa, dùng
 * ngày DỰ KIẾN của milestone kích hoạt (Milestone.plannedDate) làm ước tính.
 */
import { prisma } from "@/lib/prisma";
import { computeStageGrossAmount } from "@/lib/payment-calc";

export interface ForecastItem {
  date: string; // ISO — ngày chính thức hoặc dự kiến
  isEstimated: boolean;
  label: string;
  amount: number;
  type: "contractor" | "materials" | "interior" | "equipment" | "other";
  /** Nhóm con theo loại dòng tiền — vật tư/thiết bị/nội thất dùng để gộp hiển thị */
  category?: string;
  contractId?: string;
  contractCode?: string;
  contractTitle?: string;
  vendorName?: string;
}

export interface MonthlyForecast {
  monthKey: string; // "2026-07"
  monthLabel: string; // "T7/2026"
  total: number;
  items: ForecastItem[];
}

export interface CashflowForecast {
  months: MonthlyForecast[];
  remaining: { items: ForecastItem[]; undated: Pick<ForecastItem, "label" | "amount" | "contractTitle">[] };
  /** Khoản chưa có ngày dự kiến/thực tế nên chưa đưa vào tháng cụ thể */
  undated: { label: string; type: ForecastItem["type"]; amount: number; note?: string }[];
}

export interface ActualCashflow {
  items: ForecastItem[];
  /** Actual đã có số tiền nhưng chưa có ngày thực chi đủ tin cậy để đặt lên biểu đồ. */
  undated: { label: string; type: ForecastItem["type"]; amount: number; note?: string }[];
}

/**
 * Dòng tiền actual chỉ dùng ngày phát sinh thực tế. Không lấy neededByDate/ngày kế hoạch
 * để tránh biến forecast thành lịch sử đã chi.
 */
export async function getActualCashflow(projectId: string): Promise<ActualCashflow> {
  const [transactions, otherExpenses] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where: { paymentStage: { contract: { projectId } } },
      include: { paymentStage: { include: { contract: { include: { vendor: true } } } } },
      orderBy: { paidDate: "asc" },
    }),
    prisma.otherExpense.findMany({
      where: { projectId, status: "PAID", actualCost: { not: null } },
    }),
  ]);

  const items: ForecastItem[] = transactions.map((transaction) => ({
    date: transaction.paidDate.toISOString(),
    isEstimated: false,
    label: `Đợt ${transaction.paymentStage.stageNo}: ${transaction.paymentStage.name} (${transaction.paymentStage.contract.code})`,
    amount: Number(transaction.amount),
    type: "contractor",
    category: transaction.paymentStage.contract.category,
    contractId: transaction.paymentStage.contract.id,
    contractCode: transaction.paymentStage.contract.code,
    contractTitle: transaction.paymentStage.contract.title,
    vendorName: transaction.paymentStage.contract.vendor.name,
  }));
  const undated: ActualCashflow["undated"] = [];
  for (const expense of otherExpenses) {
    const amount = Number(expense.actualCost);
    if (!amount) continue;
    if (!expense.expenseDate) {
      undated.push({ label: expense.title, type: "other", amount, note: "Chưa có ngày thực chi" });
      continue;
    }
    items.push({
      date: expense.expenseDate.toISOString(), isEstimated: false, label: expense.title,
      amount, type: "other", category: "Phát sinh khác",
    });
  }
  return { items: items.sort((a, b) => a.date.localeCompare(b.date)), undated };
}

export async function getMonthlyForecast(projectId: string): Promise<CashflowForecast> {
  const [stages, otherExpenses] = await Promise.all([
    prisma.paymentStage.findMany({
      where: { contract: { projectId } },
      include: { contract: { include: { vendor: true } }, triggerMilestone: true },
    }),
    prisma.otherExpense.findMany({ where: { projectId } }),
  ]);

  const items: ForecastItem[] = [];
  const undated: CashflowForecast["undated"] = [];
  const remaining: CashflowForecast["remaining"] = { items: [], undated: [] };

  // Subtract payments on the original installment, even when paid in another month.
  function addRemaining(item: ForecastItem, paid: number) {
    const amount = item.amount - paid;
    if (amount <= 0) return;
    if (item.date) remaining.items.push({ ...item, amount });
    else remaining.undated.push({ label: item.label, amount, contractTitle: item.contractTitle });
  }

  for (const s of stages) {
    const effectiveDate = s.dueDate ?? s.triggerMilestone?.plannedDate ?? null;
    const gross = computeStageGrossAmount({
      contractValue: Number(s.contract.contractValue),
      vatRate: Number(s.contract.vatRate),
      retentionPct: Number(s.contract.retentionPct),
      percent: Number(s.percent),
      isFinal: s.isFinal,
    });
    const plannedAmount = Math.round(gross);
    const item: ForecastItem = {
      date: effectiveDate?.toISOString() ?? "",
      isEstimated: !s.dueDate,
      label: `Đợt ${s.stageNo}: ${s.name} (${s.contract.code})`,
      amount: plannedAmount,
      type: "contractor",
      category: s.contract.category,
      contractId: s.contract.id,
      contractCode: s.contract.code,
      contractTitle: s.contract.title,
      vendorName: s.contract.vendor.name,
    };
    if (effectiveDate) items.push(item);
    else undated.push({ label: `Đợt ${s.stageNo}: ${s.name}`, type: "contractor", amount: plannedAmount, note: s.contract.code });
    if (s.status !== "PAID") addRemaining(item, Number(s.paidAmount ?? 0));
  }

  for (const expense of otherExpenses) {
    const amount = Number(expense.plannedCost ?? expense.actualCost);
    if (!amount) continue;
    const item: ForecastItem = {
      date: expense.expenseDate?.toISOString() ?? "", isEstimated: true, label: expense.title,
      amount, type: "other", category: "Phát sinh khác",
    };
    if (expense.expenseDate) items.push(item);
    else undated.push({ label: expense.title, type: "other", amount, note: "Phát sinh khác" });
    if (expense.status !== "PAID") addRemaining(item, 0);
  }

  const groups = new Map<string, ForecastItem[]>();
  for (const it of items) {
    const d = new Date(it.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(it);
  }

  const months = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, its]) => {
      const [y, m] = monthKey.split("-");
      return {
        monthKey,
        monthLabel: `T${Number(m)}/${y}`,
        total: its.reduce((s, i) => s + i.amount, 0),
        items: its.sort((a, b) => a.date.localeCompare(b.date)),
      };
    });

  return { months, undated, remaining };
}
