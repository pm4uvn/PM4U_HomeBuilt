"use server";

/* Server Actions — Module 4: Rủi ro đặc thù */

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { RISK_STATUS } from "@/lib/labels";
import { uploadEntityFiles, deleteEntityFile, type UploadPhotosState } from "@/lib/documents";
import type { RiskCategory, RiskSeverity, RiskStatus, RiskProbability, RiskResponseStrategy, IdleCause } from "@prisma/client";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const numOrNull = (fd: FormData, k: string) => {
  const v = str(fd, k).replace(/[.,\s]/g, "");
  return v === "" ? null : Number(v);
};
const dateOrNull = (fd: FormData, k: string) => (str(fd, k) ? new Date(str(fd, k)) : null);

function revalidate() {
  revalidatePath("/risks");
  revalidatePath("/schedule/todo");
  revalidatePath("/");
}

export async function createRisk(projectId: string, fd: FormData) {
  await requireUser();
  await prisma.riskLog.create({
    data: {
      projectId,
      category: str(fd, "category") as RiskCategory,
      title: str(fd, "title"),
      description: str(fd, "description") || null,
      probability: (str(fd, "probability") || "MEDIUM") as RiskProbability,
      severity: str(fd, "severity") as RiskSeverity,
      responseStrategy: (str(fd, "responseStrategy") || "MITIGATE") as RiskResponseStrategy,
      owner: str(fd, "owner") || null,
      estimatedCostImpact: numOrNull(fd, "estimatedCostImpact"),
      mitigationPlan: str(fd, "mitigationPlan") || null,
    },
  });
  revalidate();
}

export async function updateRisk(riskId: string, fd: FormData) {
  await requireUser();
  await prisma.riskLog.update({
    where: { id: riskId },
    data: {
      category: str(fd, "category") as RiskCategory,
      title: str(fd, "title"),
      description: str(fd, "description") || null,
      probability: str(fd, "probability") as RiskProbability,
      severity: str(fd, "severity") as RiskSeverity,
      responseStrategy: str(fd, "responseStrategy") as RiskResponseStrategy,
      owner: str(fd, "owner") || null,
      estimatedCostImpact: numOrNull(fd, "estimatedCostImpact"),
      actualCostImpact: numOrNull(fd, "actualCostImpact"),
      mitigationPlan: str(fd, "mitigationPlan") || null,
    },
  });
  revalidate();
}

export async function deleteRisk(riskId: string) {
  await requireUser();
  await prisma.riskLog.delete({ where: { id: riskId } });
  revalidate();
}

export async function addRiskFromTemplate(
  projectId: string,
  data: { title: string; category: RiskCategory; severity: RiskSeverity; description: string; mitigationActions: string[] },
) {
  await requireUser();
  await prisma.riskLog.create({
    data: {
      projectId,
      category: data.category,
      title: data.title,
      description: data.description,
      severity: data.severity,
      mitigationActions: {
        create: data.mitigationActions.map((label, i) => ({ label, sortOrder: i })),
      },
    },
  });
  revalidate();
}

/** Tick nhanh 1 hoạt động giảm thiểu rủi ro — như checklist nhật ký */
export async function toggleRiskMitigationAction(id: string, isDone: boolean) {
  await requireUser();
  await prisma.riskMitigationAction.update({
    where: { id },
    data: { isDone, doneAt: isDone ? new Date() : null },
  });
  revalidate();
}

/** Thêm 1 hoạt động giảm thiểu rủi ro riêng lẻ (ngoài lúc tạo hàng loạt từ template) — dùng ở "Việc cần làm" */
export async function addRiskMitigationAction(riskId: string, label: string) {
  await requireUser();
  const text = label.trim();
  if (!text) return;
  const count = await prisma.riskMitigationAction.count({ where: { riskId } });
  await prisma.riskMitigationAction.create({ data: { riskId, label: text, sortOrder: count } });
  revalidate();
}

export async function updateRiskMitigationActionLabel(id: string, label: string) {
  await requireUser();
  const text = label.trim();
  if (!text) return;
  await prisma.riskMitigationAction.update({ where: { id }, data: { label: text } });
  revalidate();
}

export async function deleteRiskMitigationAction(id: string) {
  await requireUser();
  await prisma.riskMitigationAction.delete({ where: { id } });
  revalidate();
}

/** Ảnh hiện trường bằng chứng gắn vào 1 hoạt động giảm thiểu rủi ro */
export async function uploadRiskActionPhotos(
  actionId: string,
  projectId: string,
  _prev: UploadPhotosState,
  fd: FormData,
): Promise<UploadPhotosState> {
  await requireUser();
  const res = await uploadEntityFiles({ riskMitigationActionId: actionId }, projectId, "SITE_PHOTO", fd, "Chưa chọn ảnh nào");
  if (res.ok) revalidate();
  return res;
}

/** Ghi âm giọng nói gắn vào 1 hoạt động giảm thiểu rủi ro */
export async function uploadRiskActionVoiceNote(
  actionId: string,
  projectId: string,
  _prev: UploadPhotosState,
  fd: FormData,
): Promise<UploadPhotosState> {
  await requireUser();
  const res = await uploadEntityFiles({ riskMitigationActionId: actionId }, projectId, "VOICE_NOTE", fd, "Chưa có bản ghi âm nào");
  if (res.ok) revalidate();
  return res;
}

/** Tệp tài liệu bất kỳ gắn vào 1 hoạt động giảm thiểu rủi ro */
export async function uploadRiskActionFile(
  actionId: string,
  projectId: string,
  _prev: UploadPhotosState,
  fd: FormData,
): Promise<UploadPhotosState> {
  await requireUser();
  const res = await uploadEntityFiles({ riskMitigationActionId: actionId }, projectId, "OTHER", fd, "Chưa chọn tệp nào");
  if (res.ok) revalidate();
  return res;
}

/** Xóa 1 ảnh/ghi âm/tệp đã gắn vào hoạt động giảm thiểu rủi ro (dùng chung cho cả 3 loại) */
export async function deleteRiskActionDoc(id: string) {
  await requireUser();
  await deleteEntityFile(id);
  revalidate();
}

export async function updateRiskStatus(riskId: string, status: RiskStatus) {
  const user = await requireUser();
  const risk = await prisma.riskLog.update({
    where: { id: riskId },
    data: { status, closedAt: status === "CLOSED" ? new Date() : null },
  });
  await logAudit({
    projectId: risk.projectId,
    actorEmail: user.email,
    action: "RISK_STATUS_CHANGED",
    entityType: "RiskLog",
    entityId: riskId,
    summary: `Đổi trạng thái rủi ro "${risk.title}" → ${RISK_STATUS[status] ?? status}`,
  });
  revalidate();
}

export async function createNeighborSurvey(projectId: string, fd: FormData) {
  await requireUser();
  await prisma.neighborSurvey.create({
    data: {
      projectId,
      neighborAddress: str(fd, "neighborAddress"),
      neighborName: str(fd, "neighborName") || null,
      neighborPhone: str(fd, "neighborPhone") || null,
      surveyDate: dateOrNull(fd, "surveyDate") ?? new Date(),
      hasExistingCracks: fd.get("hasExistingCracks") === "on",
      notes: str(fd, "notes") || null,
    },
  });
  revalidate();
}

export async function startIdleWait(fd: FormData) {
  await requireUser();
  await prisma.idleWaitLog.create({
    data: {
      contractId: str(fd, "contractId"),
      cause: str(fd, "cause") as IdleCause,
      startDate: dateOrNull(fd, "startDate") ?? new Date(),
      dailyPenalty: numOrNull(fd, "dailyPenalty") ?? 0,
      note: str(fd, "note") || null,
    },
  });
  revalidate();
}

export async function stopIdleWait(idleLogId: string) {
  await requireUser();
  await prisma.idleWaitLog.update({
    where: { id: idleLogId },
    data: { endDate: new Date() },
  });
  revalidate();
}

export async function createPilingRecord(projectId: string, fd: FormData) {
  await requireUser();
  await prisma.pilingRecord.create({
    data: {
      projectId,
      testPileCount: Number(str(fd, "testPileCount") || 0),
      testPileAvgDepth: Number(str(fd, "testPileAvgDepth") || 0),
      designPileLength: Number(str(fd, "designPileLength") || 0),
      unitPricePerMeter: numOrNull(fd, "unitPricePerMeter") ?? 0,
      returnFreightFee: numOrNull(fd, "returnFreightFee"),
    },
  });
  revalidate();
}

export async function addPileItem(pilingRecordId: string, fd: FormData) {
  await requireUser();
  const plannedLength = Number(str(fd, "plannedLength"));
  const actualDepth = str(fd, "actualDepth") ? Number(str(fd, "actualDepth")) : null;
  await prisma.pileItem.create({
    data: {
      pilingRecordId,
      pileNo: Number(str(fd, "pileNo")),
      plannedLength,
      actualDepth,
      // Phần cọc dư = chiều dài đặt hàng - độ sâu ép thực tế
      cutOffLength: actualDepth != null ? Math.max(0, plannedLength - actualDepth) : null,
      pressedAt: dateOrNull(fd, "pressedAt"),
    },
  });
  revalidate();
}
