/**
 * Tổng hợp ngân sách: hợp đồng là nguồn chi phí chính.
 *  (1) Toàn bộ hợp đồng nhà thầu (PaymentStage đã PAID/PARTIAL), gồm cả phần hoàn thiện
 *  (2) Vật tư hoàn thiện chỉ dùng đối chiếu plan/actual, KHÔNG cộng vào tổng
 *  (3) Nội thất (OwnerPurchaseItem category LOOSE_FURNITURE)
 *  (4) Thiết bị điện tử gắn vào dự án (ThietBiDuAn — cùng bảng riêng, cùng pattern với vật tư)
 *  (5) Chi phí phát sinh khác (OtherExpense)
 * + Phát sinh đã duyệt (Variation APPROVED)
 */
import { prisma } from "@/lib/prisma";
import { computeStageGrossAmount } from "@/lib/payment-calc";
import { isInThietThachMaterialContract } from "@/lib/thiet-thach-material-scope";
import { tinhThanhTien } from "@/lib/vattu-calc";

export interface BudgetSummary {
  planned: number;            // tổng ngân sách dự kiến của dự án
  contractorPlanned: number;  // tổng dự kiến theo các đợt hợp đồng
  contractorPaid: number;     // đã trả nhà thầu
  interiorPlanned: number;    // kế hoạch nội thất
  interiorSpent: number;      // nội thất đã chi thực tế
  materialsPlanned: number;   // kế hoạch vật tư hoàn thiện (thành tiền dự kiến)
  materialsSpent: number;     // vật tư đã chốt giá (thành tiền chốt)
  equipmentPlanned: number;   // kế hoạch thiết bị điện tử (thành tiền dự kiến)
  equipmentSpent: number;     // thiết bị đã chốt giá (thành tiền chốt)
  otherExpensesPlanned: number; // kế hoạch chi phí phát sinh khác
  otherExpensesSpent: number;   // chi phí phát sinh khác đã chi thực tế
  totalEstimated: number;      // tổng estimated, không cộng lại vật tư đã nằm trong hợp đồng
  approvedVariations: number; // tổng phát sinh đã duyệt (+/-)
  totalSpent: number;
  overrun: boolean;
}

export async function getBudgetSummary(projectId: string): Promise<BudgetSummary> {
  const [project, stagesForEstimateAll, stagesPaidAll, interiorAgg, variationAgg, vatTuDuAnAll, thietBiDuAnAll, otherExpenseAgg] = await Promise.all([
    prisma.project.findUniqueOrThrow({ where: { id: projectId } }),
    prisma.paymentStage.findMany({
      where: { contract: { projectId } },
      select: {
        percent: true,
        isFinal: true,
        contract: {
          select: {
            contractValue: true,
            vatRate: true,
            retentionPct: true,
            code: true,
            title: true,
            vendor: { select: { name: true, type: true } },
          },
        },
      },
    }),
    prisma.paymentStage.findMany({
      where: { contract: { projectId }, status: { in: ["PAID", "PARTIAL"] } },
      select: {
        paidAmount: true,
        contract: {
          select: {
            contractValue: true,
            code: true,
            title: true,
            vendor: { select: { name: true, type: true } },
          },
        },
      },
    }),
    prisma.ownerPurchaseItem.aggregate({
      where: { projectId, category: "LOOSE_FURNITURE" },
      _sum: { actualCost: true, plannedCost: true },
    }),
    prisma.variation.aggregate({
      where: { contract: { projectId }, status: "APPROVED" },
      _sum: { costDelta: true },
    }),
    // Module vật tư (bảng riêng ngoài Prisma migrate, app single-project nên không lọc theo projectId)
    prisma.vatTuDuAn.findMany({
      where: { vatTu: { donGiaThietThach: { not: null } } },
      select: {
        khoiLuongDuKien: true, donGiaDuKien: true, thanhTienDuKien: true,
        khoiLuongThucTe: true, donGiaChot: true, thanhTienChot: true,
        vatTu: { select: { maVatTu: true, donGiaThietThach: true } },
      },
    }),
    // Module thiết bị điện tử (cùng bảng riêng ngoài Prisma migrate, cùng lý do không lọc theo projectId)
    prisma.thietBiDuAn.findMany({
      select: {
        soLuongDuKien: true, donGiaDuKien: true, thanhTienDuKien: true,
        soLuongThucTe: true, donGiaChot: true, thanhTienChot: true,
      },
    }),
    prisma.otherExpense.aggregate({
      where: { projectId },
      _sum: { actualCost: true, plannedCost: true },
    }),
  ]);

  const planned = Number(project.budgetPlanned);
  const contractorPlanned = stagesForEstimateAll.reduce(
    (sum, s) =>
      sum +
      computeStageGrossAmount({
        contractValue: Number(s.contract.contractValue),
        vatRate: Number(s.contract.vatRate),
        retentionPct: Number(s.contract.retentionPct),
        percent: Number(s.percent),
        isFinal: s.isFinal,
      }),
    0,
  );
  const contractorPaid = stagesPaidAll.reduce((sum, s) => sum + Number(s.paidAmount ?? 0), 0);
  const interiorSpent = Number(interiorAgg._sum.actualCost ?? 0);
  const vatTuTrongHopDong = vatTuDuAnAll.filter((r) => isInThietThachMaterialContract(r.vatTu.maVatTu));

  const materialsPlanned = vatTuTrongHopDong.reduce(
    (s, r) => {
      const thietThachPrice = r.vatTu.donGiaThietThach ? Number(r.vatTu.donGiaThietThach) : null;
      return s +
      (tinhThanhTien(
        r.khoiLuongDuKien ? Number(r.khoiLuongDuKien) : null,
        thietThachPrice ?? (r.donGiaDuKien ? Number(r.donGiaDuKien) : null),
        r.thanhTienDuKien ? Number(r.thanhTienDuKien) : null,
      ) ?? 0);
    },
    0,
  );
  const materialsSpent = vatTuTrongHopDong.reduce(
    (s, r) =>
      s +
      (tinhThanhTien(
        r.khoiLuongThucTe ? Number(r.khoiLuongThucTe) : null,
        r.donGiaChot ? Number(r.donGiaChot) : null,
        r.thanhTienChot ? Number(r.thanhTienChot) : null,
      ) ?? 0),
    0,
  );

  const equipmentPlanned = thietBiDuAnAll.reduce(
    (s, r) =>
      s +
      (tinhThanhTien(
        r.soLuongDuKien ? Number(r.soLuongDuKien) : null,
        r.donGiaDuKien ? Number(r.donGiaDuKien) : null,
        r.thanhTienDuKien ? Number(r.thanhTienDuKien) : null,
      ) ?? 0),
    0,
  );
  const equipmentSpent = thietBiDuAnAll.reduce(
    (s, r) =>
      s +
      (tinhThanhTien(
        r.soLuongThucTe ? Number(r.soLuongThucTe) : null,
        r.donGiaChot ? Number(r.donGiaChot) : null,
        r.thanhTienChot ? Number(r.thanhTienChot) : null,
      ) ?? 0),
    0,
  );

  const otherExpensesPlanned = Number(otherExpenseAgg._sum.plannedCost ?? 0);
  const otherExpensesSpent = Number(otherExpenseAgg._sum.actualCost ?? 0);

  // Vật tư hoàn thiện đã được cover trong các hợp đồng hoàn thiện. Hai chỉ số vật tư
  // vẫn trả về cho KPI đối chiếu, nhưng tuyệt đối không cộng lần hai vào tổng ngân sách.
  const totalSpent = contractorPaid + interiorSpent + equipmentSpent + otherExpensesSpent;
  const totalEstimated = contractorPlanned + Number(interiorAgg._sum.plannedCost ?? 0) + equipmentPlanned + otherExpensesPlanned;

  return {
    planned,
    contractorPlanned,
    contractorPaid,
    interiorPlanned: Number(interiorAgg._sum.plannedCost ?? 0),
    interiorSpent,
    materialsPlanned,
    materialsSpent,
    equipmentPlanned,
    equipmentSpent,
    otherExpensesPlanned,
    otherExpensesSpent,
    totalEstimated,
    approvedVariations: Number(variationAgg._sum.costDelta ?? 0),
    totalSpent,
    overrun: totalSpent > planned,
  };
}
