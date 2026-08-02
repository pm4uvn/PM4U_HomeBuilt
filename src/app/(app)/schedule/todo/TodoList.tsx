"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Card } from "@/components/ui";
import { fmtDate, todayVN } from "@/lib/format";
import type { TodoItem, TodoSource } from "@/services/todo.service";
import type { TodoCommentSource } from "@prisma/client";
import {
  toggleDailyLogItem, toggleMilestoneTask, toggleChecklistItem, updateDailyLogItemFields, updateMilestoneTaskFields,
  deleteDailyLogItem, addDailyLogItemQuick,
  deleteMilestoneTask, updateMilestoneTaskLabel, addMilestoneTaskQuick,
  deleteChecklistItem, updateChecklistItemLabel, addChecklistItemQuick,
  uploadMilestoneTaskVoiceNote, deleteMilestoneTaskPhoto, uploadDailyLogItemVoiceNote, deleteDailyLogItemPhoto,
  uploadMilestoneChecklistItemVoiceNote, deleteMilestoneChecklistItemPhoto,
  uploadDailyLogItemFile, uploadMilestoneTaskFile, uploadMilestoneChecklistItemFile,
} from "../actions";
import {
  toggleRiskMitigationAction, deleteRiskMitigationAction, updateRiskMitigationActionLabel, addRiskMitigationAction,
  uploadRiskActionPhotos, uploadRiskActionVoiceNote, uploadRiskActionFile, deleteRiskActionDoc,
} from "../../risks/actions";
import {
  updateIssueStatus, deleteIssue, updateIssueTitle, addIssueQuick,
  uploadIssuePhotos, uploadIssueVoiceNote, uploadIssueFile, deleteIssueDoc,
} from "../../issues/actions";
import {
  updateDefectStatus, deleteDefect, updateDefectTitle, addDefectQuick,
  uploadDefectPhotos, uploadDefectVoiceNote, uploadDefectFile, deleteDefectDoc,
} from "../../defects/actions";
import { TodoDiscussion, DailyLogItemPhotos, MilestoneTaskPhotos, MilestoneChecklistItemPhotos, VoiceNotes } from "../forms";
import { EntityPhotos, EntityFiles } from "@/components/Attachments";

export type MilestoneOption = { id: string; name: string; phaseName: string };
export type RiskOption = { id: string; title: string };

const SOURCE_LABEL: Record<TodoSource, string> = {
  DAILY_LOG: "📆 Nhật ký",
  MILESTONE_TASK: "📅 WBS tiến độ",
  MILESTONE_CHECKLIST: "✅ Checklist mốc",
  RISK_MITIGATION: "⚠️ Rủi ro",
  ISSUE: "🐞 Issue Log",
  DEFECT: "🔧 Bảo hành",
};

type FilterKey = TodoSource | "ALL" | "OVERDUE" | "DONE";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "ALL", label: "Tất cả" },
  { key: "OVERDUE", label: "Trễ hạn" },
  { key: "DAILY_LOG", label: "📆 Nhật ký" },
  { key: "MILESTONE_TASK", label: "📅 WBS tiến độ" },
  { key: "MILESTONE_CHECKLIST", label: "✅ Checklist mốc" },
  { key: "RISK_MITIGATION", label: "⚠️ Rủi ro" },
  { key: "ISSUE", label: "🐞 Issue Log" },
  { key: "DEFECT", label: "🔧 Bảo hành" },
  { key: "DONE", label: "✔️ Đã hoàn thành" },
];

/** Bấm tick = đảo trạng thái xong/chưa (2 chiều — bấm lại ở tab "Đã hoàn thành" thì quay về chưa xong) */
async function toggleItem(item: TodoItem) {
  const willBeDone = !item.isDone;
  if (item.source === "DAILY_LOG") return toggleDailyLogItem(item.id, willBeDone);
  if (item.source === "MILESTONE_TASK") return toggleMilestoneTask(item.id);
  if (item.source === "MILESTONE_CHECKLIST") return toggleChecklistItem(item.id);
  if (item.source === "ISSUE") return updateIssueStatus(item.id, willBeDone ? "RESOLVED" : "OPEN");
  if (item.source === "DEFECT") return updateDefectStatus(item.id, willBeDone ? "FIXED" : "OPEN");
  return toggleRiskMitigationAction(item.id, willBeDone);
}

/** Chỉ Nhật ký và WBS tiến độ có field Hạn/PIC riêng trong DB — Checklist mốc và Rủi ro chỉ có label+xong/chưa */
const isEditableSource = (source: TodoSource) => source === "DAILY_LOG" || source === "MILESTONE_TASK";

async function updateDue(item: TodoItem, value: string) {
  if (item.source === "DAILY_LOG") return updateDailyLogItemFields(item.id, { dueDate: value || null });
  if (item.source === "MILESTONE_TASK") return updateMilestoneTaskFields(item.id, { dueDate: value || null });
}

async function updatePic(item: TodoItem, value: string) {
  if (item.source === "DAILY_LOG") return updateDailyLogItemFields(item.id, { pic: value });
  if (item.source === "MILESTONE_TASK") return updateMilestoneTaskFields(item.id, { responsible: value });
}

/**
 * MilestoneTask không có field "Bắt đầu" riêng trong DB (chỉ lưu dueDate + durationDays, giống cách
 * DetailGantt tính) — sửa Bắt đầu thực chất là ghi lại durationDays = Hạn - Bắt đầu, giữ nguyên Hạn.
 */
async function updateStart(item: TodoItem, value: string) {
  if (item.source === "DAILY_LOG") return updateDailyLogItemFields(item.id, { startDate: value || null });
  if (item.source === "MILESTONE_TASK") {
    if (!value || !item.dueDate) return;
    const days = Math.max(1, Math.round((new Date(item.dueDate).getTime() - new Date(value).getTime()) / 86_400_000));
    return updateMilestoneTaskFields(item.id, { durationDays: days });
  }
}

async function updatePercent(item: TodoItem, value: number) {
  if (item.source === "DAILY_LOG") return updateDailyLogItemFields(item.id, { percentComplete: value });
  if (item.source === "MILESTONE_TASK") return updateMilestoneTaskFields(item.id, { percentComplete: value });
}

/** Sửa tên/tiêu đề — mọi nguồn đều sửa được (khác Hạn/PIC/Bắt đầu/% chỉ 2 nguồn có field riêng) */
async function updateLabel(item: TodoItem, label: string) {
  switch (item.source) {
    case "DAILY_LOG": return updateDailyLogItemFields(item.id, { label });
    case "MILESTONE_TASK": return updateMilestoneTaskLabel(item.id, label);
    case "MILESTONE_CHECKLIST": return updateChecklistItemLabel(item.id, label);
    case "RISK_MITIGATION": return updateRiskMitigationActionLabel(item.id, label);
    case "ISSUE": return updateIssueTitle(item.id, label);
    case "DEFECT": return updateDefectTitle(item.id, label);
  }
}

/** Xóa hẳn — mọi nguồn đều xóa được */
async function deleteItem(item: TodoItem) {
  switch (item.source) {
    case "DAILY_LOG": return deleteDailyLogItem(item.id);
    case "MILESTONE_TASK": return deleteMilestoneTask(item.id);
    case "MILESTONE_CHECKLIST": return deleteChecklistItem(item.id);
    case "RISK_MITIGATION": return deleteRiskMitigationAction(item.id);
    case "ISSUE": return deleteIssue(item.id);
    case "DEFECT": return deleteDefect(item.id);
  }
}

/**
 * Thêm mới — DAILY_LOG/ISSUE/DEFECT chỉ cần tên (tự gắn vào nhật ký hôm nay / tạo bản ghi mới với
 * loại mặc định OTHER). MILESTONE_TASK/MILESTONE_CHECKLIST/RISK_MITIGATION cần chọn cha (mốc/rủi
 * ro) trước vì đây là việc con — không có cha thì không biết gắn vào đâu.
 */
async function addQuickItem(source: TodoSource, projectId: string, label: string, parentId: string) {
  switch (source) {
    case "DAILY_LOG": return addDailyLogItemQuick(projectId, label);
    case "MILESTONE_TASK": return parentId ? addMilestoneTaskQuick(parentId, label) : undefined;
    case "MILESTONE_CHECKLIST": return parentId ? addChecklistItemQuick(parentId, label) : undefined;
    case "RISK_MITIGATION": return parentId ? addRiskMitigationAction(parentId, label) : undefined;
    case "ISSUE": return addIssueQuick(projectId, label);
    case "DEFECT": return addDefectQuick(projectId, label);
  }
}

/** Nguồn nào thêm mới cần chọn mốc/rủi ro cha trước (việc con), nguồn nào thêm thẳng được luôn */
const needsParent = (source: TodoSource) =>
  source === "MILESTONE_TASK" || source === "MILESTONE_CHECKLIST" || source === "RISK_MITIGATION";

/** input type="date" cho gõ tay tới 6 chữ số năm khi chưa gõ xong — chỉ lưu DB khi năm hợp lý */
const isSaneDate = (iso: string) => {
  const y = new Date(iso).getFullYear();
  return !isNaN(y) && y >= 1970 && y <= 2200;
};

const EDIT_INPUT = "bg-transparent text-[11px] border border-transparent rounded px-0.5 hover:border-line focus:border-brand outline-none w-full";

type SortKey = "label" | "source" | "context" | "pic" | "startDate" | "dueDate" | "percentComplete" | "delayDays";
type SortDir = "asc" | "desc";

/** So sánh chuỗi kiểu "tự nhiên": tách số ra so sánh bằng giá trị số, không so ký tự -> "10." không
 * còn bị xếp trước "2." (đúng thứ tự thi công 1,2,3...10,11,12 thay vì 1,10,11,12,2,3...) */
function naturalCompare(a: string, b: string): number {
  const re = /(\d+)|(\D+)/g;
  const pa = a.match(re) ?? [];
  const pb = b.match(re) ?? [];
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? "";
    const y = pb[i] ?? "";
    if (x === y) continue;
    const nx = Number(x);
    const ny = Number(y);
    if (!isNaN(nx) && !isNaN(ny)) return nx - ny;
    return x.localeCompare(y, "vi");
  }
  return 0;
}

/**
 * 1 dòng bảng — Hạn/PIC/Bắt đầu/% sửa trực tiếp tại đây cho Nhật ký/WBS tiến độ (2 nguồn có field
 * riêng trong DB). Key gắn theo (id + dueDate + pic + startDate + percentComplete) ở nơi gọi để ép
 * remount lấy state mới mỗi khi dữ liệu đổi từ nơi khác (Gantt chi tiết, Detail Plan, Nhật ký) —
 * đảm bảo DB luôn là nguồn duy nhất.
 */
/** Mọi nguồn đều bình luận/thả cảm xúc/ảnh/ghi âm/tệp được — xem nhánh render riêng theo từng nguồn bên dưới */

function TodoRow({ item, onToggle, myEmail }: { item: TodoItem; onToggle: (willBeDone: boolean) => void; myEmail: string }) {
  const [isPending, startTransition] = useTransition();
  const [due, setDue] = useState(item.dueDate ? item.dueDate.slice(0, 10) : "");
  const [start, setStart] = useState(item.startDate ? item.startDate.slice(0, 10) : "");
  const [percent, setPercent] = useState(item.percentComplete != null ? String(item.percentComplete) : "");
  const [pic, setPic] = useState(item.pic ?? "");
  const [picTouched, setPicTouched] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editingLabel, setEditingLabel] = useState(false);
  const [label, setLabel] = useState(item.label);
  const editable = isEditableSource(item.source);
  const isLate = !!due && due < todayVN();
  const picListId = "todo-pic-options";

  const commentCount = item.comments?.length ?? 0;
  const reactionCount = item.reactions?.reduce((s, r) => s + r.count, 0) ?? 0;
  const photoCount = item.photos?.length ?? 0;
  const voiceCount = item.voiceNotes?.length ?? 0;
  const canExpand = true; // mọi nguồn đều bình luận được — luôn cho xổ ra

  return (
    <>
      <tr className="border-b border-grid last:border-0 align-top">
        <td className="py-2 pr-2">
          <input
            type="checkbox"
            checked={item.isDone}
            disabled={isPending}
            onChange={() => {
              onToggle(!item.isDone);
              startTransition(() => toggleItem(item));
            }}
          />
        </td>
        <td className="py-2 pr-2 text-[13px] text-ink-2 max-w-[280px]">
          <div className="flex items-start gap-1.5">
            {canExpand && (
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="text-muted shrink-0 mt-0.5 text-[11px]"
                title="Bình luận/ảnh/ghi âm"
              >
                {expanded ? "▾" : "▸"}
              </button>
            )}
            <div className="min-w-0 flex-1">
              {editingLabel ? (
                <input
                  type="text"
                  autoFocus
                  value={label}
                  className={EDIT_INPUT}
                  onChange={(e) => setLabel(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  onBlur={() => {
                    setEditingLabel(false);
                    const trimmed = label.trim();
                    if (!trimmed) { setLabel(item.label); return; }
                    if (trimmed !== item.label) startTransition(() => { void updateLabel(item, trimmed); });
                  }}
                />
              ) : (
                <div className="cursor-text hover:bg-page rounded px-0.5 -mx-0.5" onClick={() => setEditingLabel(true)} title="Bấm để sửa">
                  {item.label}
                </div>
              )}
              {/* Luôn hiện chỉ dấu bình luận/cảm xúc/ảnh/ghi âm ngay dưới tên việc, không cần mở rộng mới thấy có gì */}
              {(commentCount > 0 || reactionCount > 0 || photoCount > 0 || voiceCount > 0) && (
                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted">
                  {commentCount > 0 && <span>💬 {commentCount}</span>}
                  {reactionCount > 0 && <span>👍 {reactionCount}</span>}
                  {photoCount > 0 && <span>📷 {photoCount}</span>}
                  {voiceCount > 0 && <span>🎙️ {voiceCount}</span>}
                </div>
              )}
            </div>
          </div>
        </td>
        <td className="py-2 pr-2">
          <span className="px-1.5 py-0.5 rounded bg-grid text-muted whitespace-nowrap text-[11px]">{SOURCE_LABEL[item.source]}</span>
        </td>
        <td className="py-2 pr-2 text-muted text-[12px] max-w-[220px]">{item.context}</td>
        <td className="py-2 pr-2 text-[12px]">
          {editable ? (
            <input
              type="text"
              list={picListId}
              value={pic}
              placeholder="PIC..."
              className={EDIT_INPUT}
              onFocus={() => { setPic(""); setPicTouched(false); }} // xóa tạm để datalist hiện đủ danh sách thay vì lọc theo tên đang có sẵn
              onChange={(e) => { setPic(e.target.value); setPicTouched(true); }}
              onBlur={() => {
                if (!picTouched) { setPic(item.pic ?? ""); return; } // chỉ bấm vào rồi bấm ra, chưa chọn/gõ gì -> khôi phục, không lưu rỗng
                if (pic !== (item.pic ?? "")) startTransition(() => { void updatePic(item, pic); });
              }}
            />
          ) : (
            <span className="text-muted">{item.pic ?? "—"}</span>
          )}
        </td>
        <td className="py-2 pr-2 text-[12px] whitespace-nowrap">
          {editable ? (
            <input
              type="date"
              value={start}
              className={EDIT_INPUT}
              onChange={(e) => {
                setStart(e.target.value);
                if (e.target.value && !isSaneDate(e.target.value)) return; // đang gõ dở/ngày rác — chưa lưu
                startTransition(() => { void updateStart(item, e.target.value); });
              }}
            />
          ) : item.startDate ? (
            <span className="text-muted">{fmtDate(item.startDate)}</span>
          ) : (
            <span className="text-muted">—</span>
          )}
        </td>
        <td className="py-2 pr-2 text-[12px] whitespace-nowrap">
          {editable ? (
            <input
              type="date"
              value={due}
              className={EDIT_INPUT}
              style={{ color: isLate ? "var(--critical)" : undefined, borderColor: isLate ? "var(--critical)" : undefined }}
              onChange={(e) => {
                setDue(e.target.value);
                if (e.target.value && !isSaneDate(e.target.value)) return; // đang gõ dở/ngày rác — chưa lưu
                startTransition(() => { void updateDue(item, e.target.value); });
              }}
            />
          ) : item.dueDate ? (
            <span style={{ color: item.isOverdue ? "var(--critical)" : "var(--text-muted)" }}>{fmtDate(item.dueDate)}</span>
          ) : (
            <span className="text-muted">—</span>
          )}
        </td>
        <td className="py-2 pr-2 text-[12px] whitespace-nowrap" style={{ color: item.percentComplete != null && item.percentComplete >= 100 ? "var(--good)" : undefined }}>
          {editable ? (
            <input
              type="number"
              min={0}
              max={100}
              value={percent}
              className={`${EDIT_INPUT} w-12`}
              onChange={(e) => setPercent(e.target.value)}
              onBlur={() => {
                const n = Number(percent);
                if (percent === "" || isNaN(n)) { setPercent(item.percentComplete != null ? String(item.percentComplete) : ""); return; }
                if (n !== item.percentComplete) startTransition(() => { void updatePercent(item, n); });
              }}
            />
          ) : item.percentComplete != null ? (
            `${item.percentComplete}%`
          ) : (
            "—"
          )}
        </td>
        <td className="py-2 pr-2 text-[12px] font-semibold whitespace-nowrap" style={{ color: item.delayDays != null ? "var(--critical)" : undefined }}>
          {item.delayDays != null ? `⚠️ ${item.delayDays}d` : "—"}
        </td>
        <td className="py-2">
          <div className="flex items-center gap-2 justify-end whitespace-nowrap">
            <Link href={item.href} className="text-brand text-xs font-semibold hover:underline">
              Xem →
            </Link>
            <button
              type="button"
              title="Xóa việc này"
              onClick={() => {
                if (!confirm(`Xóa "${item.label}"?`)) return;
                startTransition(() => { void deleteItem(item); });
              }}
              className="text-critical text-xs opacity-60 hover:opacity-100"
            >
              🗑
            </button>
          </div>
        </td>
      </tr>
      {expanded && canExpand && (
        <tr className="border-b border-grid last:border-0">
          <td></td>
          <td colSpan={9} className="pb-3 pt-1">
            <div className="space-y-1.5">
              <TodoDiscussion
                source={item.source as TodoCommentSource}
                entityId={item.id}
                projectId={item.projectId}
                comments={item.comments ?? []}
                reactions={item.reactions ?? []}
                myEmail={myEmail}
              />
              {item.source === "DAILY_LOG" && (
                <div className="flex flex-wrap gap-3 items-start">
                  <DailyLogItemPhotos itemId={item.id} projectId={item.projectId} photos={item.photos ?? []} />
                  <VoiceNotes
                    notes={item.voiceNotes ?? []}
                    entityId={item.id}
                    projectId={item.projectId}
                    uploadAction={uploadDailyLogItemVoiceNote}
                    onDelete={deleteDailyLogItemPhoto}
                  />
                  <EntityFiles entityId={item.id} projectId={item.projectId} files={item.files ?? []} uploadAction={uploadDailyLogItemFile} onDelete={deleteDailyLogItemPhoto} />
                </div>
              )}
              {item.source === "MILESTONE_TASK" && (
                <div className="flex flex-wrap gap-3 items-start">
                  <MilestoneTaskPhotos taskId={item.id} projectId={item.projectId} photos={item.photos ?? []} />
                  <VoiceNotes
                    notes={item.voiceNotes ?? []}
                    entityId={item.id}
                    projectId={item.projectId}
                    uploadAction={uploadMilestoneTaskVoiceNote}
                    onDelete={deleteMilestoneTaskPhoto}
                  />
                  <EntityFiles entityId={item.id} projectId={item.projectId} files={item.files ?? []} uploadAction={uploadMilestoneTaskFile} onDelete={deleteMilestoneTaskPhoto} />
                </div>
              )}
              {item.source === "MILESTONE_CHECKLIST" && (
                <div className="flex flex-wrap gap-3 items-start">
                  <MilestoneChecklistItemPhotos itemId={item.id} projectId={item.projectId} photos={item.photos ?? []} />
                  <VoiceNotes
                    notes={item.voiceNotes ?? []}
                    entityId={item.id}
                    projectId={item.projectId}
                    uploadAction={uploadMilestoneChecklistItemVoiceNote}
                    onDelete={deleteMilestoneChecklistItemPhoto}
                  />
                  <EntityFiles entityId={item.id} projectId={item.projectId} files={item.files ?? []} uploadAction={uploadMilestoneChecklistItemFile} onDelete={deleteMilestoneChecklistItemPhoto} />
                </div>
              )}
              {item.source === "RISK_MITIGATION" && (
                <div className="flex flex-wrap gap-3 items-start">
                  <EntityPhotos entityId={item.id} projectId={item.projectId} photos={item.photos ?? []} uploadAction={uploadRiskActionPhotos} onDelete={deleteRiskActionDoc} />
                  <VoiceNotes notes={item.voiceNotes ?? []} entityId={item.id} projectId={item.projectId} uploadAction={uploadRiskActionVoiceNote} onDelete={deleteRiskActionDoc} />
                  <EntityFiles entityId={item.id} projectId={item.projectId} files={item.files ?? []} uploadAction={uploadRiskActionFile} onDelete={deleteRiskActionDoc} />
                </div>
              )}
              {item.source === "ISSUE" && (
                <div className="flex flex-wrap gap-3 items-start">
                  <EntityPhotos entityId={item.id} projectId={item.projectId} photos={item.photos ?? []} uploadAction={uploadIssuePhotos} onDelete={deleteIssueDoc} />
                  <VoiceNotes notes={item.voiceNotes ?? []} entityId={item.id} projectId={item.projectId} uploadAction={uploadIssueVoiceNote} onDelete={deleteIssueDoc} />
                  <EntityFiles entityId={item.id} projectId={item.projectId} files={item.files ?? []} uploadAction={uploadIssueFile} onDelete={deleteIssueDoc} />
                </div>
              )}
              {item.source === "DEFECT" && (
                <div className="flex flex-wrap gap-3 items-start">
                  <EntityPhotos entityId={item.id} projectId={item.projectId} photos={item.photos ?? []} uploadAction={uploadDefectPhotos} onDelete={deleteDefectDoc} />
                  <VoiceNotes notes={item.voiceNotes ?? []} entityId={item.id} projectId={item.projectId} uploadAction={uploadDefectVoiceNote} onDelete={deleteDefectDoc} />
                  <EntityFiles entityId={item.id} projectId={item.projectId} files={item.files ?? []} uploadAction={uploadDefectFile} onDelete={deleteDefectDoc} />
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

const ADDABLE_SOURCES: TodoSource[] = ["DAILY_LOG", "MILESTONE_TASK", "MILESTONE_CHECKLIST", "RISK_MITIGATION", "ISSUE", "DEFECT"];

/** Form thêm nhanh 1 việc mới — chọn Nguồn trước, WBS/Checklist/Rủi ro cần chọn thêm mốc/rủi ro cha vì là việc con */
function AddTodoForm({
  projectId, milestoneOptions, riskOptions,
}: {
  projectId: string; milestoneOptions: MilestoneOption[]; riskOptions: RiskOption[];
}) {
  const [, startTransition] = useTransition();
  const [source, setSource] = useState<TodoSource>("DAILY_LOG");
  const [parentId, setParentId] = useState("");
  const [label, setLabel] = useState("");
  const [pending, setPending] = useState(false);

  const parentRequired = needsParent(source);
  const parentOptions = source === "RISK_MITIGATION" ? riskOptions.map((r) => ({ id: r.id, label: r.title })) : milestoneOptions.map((m) => ({ id: m.id, label: `${m.phaseName} · ${m.name}` }));
  const canSubmit = label.trim() && (!parentRequired || parentId);

  const submit = () => {
    if (!canSubmit) return;
    const text = label.trim();
    setPending(true);
    startTransition(async () => {
      await addQuickItem(source, projectId, text, parentId);
      setPending(false);
      setLabel("");
    });
  };

  return (
    <div className="flex items-center gap-2 flex-wrap bg-page rounded-lg p-2">
      <select
        value={source}
        onChange={(e) => { setSource(e.target.value as TodoSource); setParentId(""); }}
        className="text-[12px] border border-line rounded px-2 py-1.5 bg-surface"
      >
        {ADDABLE_SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
      </select>
      {parentRequired && (
        <select
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          className="text-[12px] border border-line rounded px-2 py-1.5 bg-surface min-w-[160px] max-w-[260px]"
        >
          <option value="">
            {source === "RISK_MITIGATION" ? "— Chọn rủi ro —" : "— Chọn mốc —"}
          </option>
          {parentOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      )}
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        placeholder={parentRequired && !parentId ? "Chọn cha trước..." : "Tên việc mới..."}
        disabled={parentRequired && !parentId}
        className="flex-1 min-w-[180px] text-[13px] border border-line rounded px-2 py-1.5 bg-surface outline-none focus:border-brand disabled:opacity-50"
      />
      <button
        type="button"
        onClick={submit}
        disabled={!canSubmit || pending}
        className="text-[13px] font-semibold rounded-lg px-3 py-1.5 bg-brand text-white disabled:opacity-40"
      >
        {pending ? "Đang thêm..." : "+ Thêm"}
      </button>
    </div>
  );
}

export function TodoList({
  items: rawItems, picOptions = [], myEmail = "", projectId, milestoneOptions = [], riskOptions = [],
}: {
  items: TodoItem[]; picOptions?: string[]; myEmail?: string;
  projectId: string; milestoneOptions?: MilestoneOption[]; riskOptions?: RiskOption[];
}) {
  const [filter, setFilter] = useState<FilterKey>("ALL");
  // Ghi đè isDone cục bộ ngay khi bấm tick (2 chiều: xong <-> chưa xong) để phản hồi tức thì, không
  // cần đợi revalidate — key theo id, xoá override khi props items mới (từ server) khớp lại giá trị.
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  // Mặc định sắp theo Bối cảnh (giai đoạn) — WBS tiến độ/Checklist mốc theo đúng trình tự I → II →
  // III... thay vì trộn lẫn theo hạn, dễ đối chiếu với tiến độ thi công thật.
  const [sortKey, setSortKey] = useState<SortKey>("context");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const items = rawItems.map((it) => (overrides.has(it.id) ? { ...it, isDone: overrides.get(it.id)! } : it));

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  };
  const sortArrow = (key: SortKey) => (sortKey === key ? (sortDir === "asc" ? " ▲" : " ▼") : "");

  const visible = items.filter((it) => {
    if (filter === "DONE") return it.isDone;
    if (it.isDone) return false;
    if (filter === "ALL") return true;
    if (filter === "OVERDUE") return it.isOverdue;
    return it.source === filter;
  });

  const sorted = [...visible].sort((a, b) => {
    // Bối cảnh: theo đúng trình tự giai đoạn thi công (phaseOrder) trước, rồi mới đến tên mốc/việc
    // (natural-sort để "10." không bị xếp trước "2." như so sánh chuỗi thường) — không thuộc giai
    // đoạn nào (Nhật ký/Rủi ro/Issue/Bảo hành) thì xếp theo tên bối cảnh, luôn ở cuối.
    if (sortKey === "context") {
      if (a.phaseOrder != null && b.phaseOrder != null && a.phaseOrder !== b.phaseOrder) {
        return sortDir === "asc" ? a.phaseOrder - b.phaseOrder : b.phaseOrder - a.phaseOrder;
      }
      if ((a.phaseOrder == null) !== (b.phaseOrder == null)) return a.phaseOrder == null ? 1 : -1;
      const cmp = naturalCompare(a.context, b.context);
      return sortDir === "asc" ? cmp : -cmp;
    }
    let av: string | number | null;
    let bv: string | number | null;
    if (sortKey === "source") { av = SOURCE_LABEL[a.source]; bv = SOURCE_LABEL[b.source]; }
    else { av = a[sortKey]; bv = b[sortKey]; }
    if (av == null && bv == null) return 0;
    if (av == null) return 1; // trống luôn xếp cuối bất kể asc/desc
    if (bv == null) return -1;
    const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv), "vi");
    return sortDir === "asc" ? cmp : -cmp;
  });

  const isPending = (it: TodoItem) => !it.isDone;
  const counts: Record<FilterKey, number> = {
    ALL: items.filter(isPending).length,
    OVERDUE: items.filter((it) => isPending(it) && it.isOverdue).length,
    DAILY_LOG: items.filter((it) => isPending(it) && it.source === "DAILY_LOG").length,
    MILESTONE_TASK: items.filter((it) => isPending(it) && it.source === "MILESTONE_TASK").length,
    MILESTONE_CHECKLIST: items.filter((it) => isPending(it) && it.source === "MILESTONE_CHECKLIST").length,
    RISK_MITIGATION: items.filter((it) => isPending(it) && it.source === "RISK_MITIGATION").length,
    ISSUE: items.filter((it) => isPending(it) && it.source === "ISSUE").length,
    DEFECT: items.filter((it) => isPending(it) && it.source === "DEFECT").length,
    DONE: items.filter((it) => it.isDone).length,
  };

  const th = (key: SortKey, label: string) => (
    <th className="py-1.5 pr-2 font-semibold cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort(key)}>
      {label}{sortArrow(key)}
    </th>
  );

  return (
    <div className="space-y-3">
      {/* datalist dùng chung cho mọi ô PIC — combobox: gợi ý sẵn nhưng vẫn gõ tên mới được */}
      <datalist id="todo-pic-options">
        {picOptions.map((p) => <option key={p} value={p} />)}
      </datalist>

      <AddTodoForm projectId={projectId} milestoneOptions={milestoneOptions} riskOptions={riskOptions} />

      <div className="flex gap-2 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`text-[13px] font-semibold rounded-lg px-3 py-1.5 border ${
              filter === f.key ? "bg-brand text-white border-brand" : "border-line bg-surface hover:bg-page text-ink-2"
            }`}
          >
            {f.label} ({counts[f.key]})
          </button>
        ))}
      </div>

      <Card>
        {sorted.length === 0 ? (
          <p className="text-center text-muted text-sm py-6">Không có việc nào trong bộ lọc này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr className="text-left text-[11px] text-muted border-b border-grid">
                  <th className="py-1.5 pr-2 font-semibold w-8"></th>
                  {th("label", "Việc cần làm")}
                  {th("source", "Nguồn")}
                  {th("context", "Bối cảnh")}
                  {th("pic", "PIC")}
                  {th("startDate", "Bắt đầu")}
                  {th("dueDate", "Hạn")}
                  {th("percentComplete", "%")}
                  {th("delayDays", "Trễ")}
                  <th className="py-1.5 font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((it) => (
                  <TodoRow
                    key={`${it.source}:${it.id}:${it.dueDate}:${it.pic}:${it.startDate}:${it.percentComplete}`}
                    item={it}
                    onToggle={(willBeDone) => setOverrides((prev) => new Map(prev).set(it.id, willBeDone))}
                    myEmail={myEmail}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
