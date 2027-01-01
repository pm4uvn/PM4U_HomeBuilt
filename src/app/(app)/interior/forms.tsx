"use client";

import { useMemo, useState, useTransition } from "react";
import { ModalButton } from "@/components/Modal";
import { Button, Card, Field, Input, Select, Tag } from "@/components/ui";
import { fmtDate, fmtVND } from "@/lib/format";
import { PURCHASE_STATUS } from "@/lib/labels";
import { createInteriorItem, deleteInteriorItem, updateInteriorItem, updateInteriorStatus } from "./actions";

export type InteriorRow = {
  id: string;
  name: string;
  plannedCost: number;
  actualCost: number | null;
  supplierName: string | null;
  neededByDate: string | null;
  status: string;
};

type ParsedInterior = {
  floor: string;
  space: string;
  item: string;
  spec: string;
};

const STATUS_SEV: Record<string, "neutral" | "warning" | "good"> = {
  PLANNED: "neutral",
  ORDERED: "warning",
  DELIVERED: "warning",
  INSTALLED: "good",
};

const STATUS_OPTIONS = Object.entries(PURCHASE_STATUS).map(([value, label]) => ({ value, label }));

function parseInteriorName(name: string): ParsedInterior {
  const [main, spec = ""] = name.split(" | ");
  const parts = main.split(" - ");
  return {
    floor: parts[0] ?? "Chưa phân tầng",
    space: parts[1] ?? "Khác",
    item: parts.slice(2).join(" - ") || main,
    spec,
  };
}

function opts(values: string[]) {
  return values.map((v) => (
    <option key={v} value={v}>
      {v}
    </option>
  ));
}

export function AddInteriorItemForm({ projectId, floors, spaces }: { projectId: string; floors: string[]; spaces: string[] }) {
  return (
    <ModalButton label="+ Thêm nội thất" title="Thêm hạng mục nội thất">
      {(close) => (
        <form
          action={async (fd) => {
            await createInteriorItem(projectId, fd);
            close();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Tầng">
              <Input name="floor" list="interior-floors" required placeholder="Tầng 3" />
            </Field>
            <Field label="Không gian">
              <Input name="space" list="interior-spaces" required placeholder="Phòng ngủ master" />
            </Field>
          </div>
          <Field label="Hạng mục">
            <Input name="item" required placeholder="Tủ quần áo" />
          </Field>
          <Field label="Kích thước / quy cách ngắn">
            <Input name="spec" placeholder="KT: 3700x600x2900" />
          </Field>
          <Field label="Mô tả">
            <Input name="description" placeholder="MDF An Cường, phụ kiện Hafele..." />
          </Field>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Dự kiến (VND)">
              <Input name="plannedCost" required inputMode="numeric" defaultValue="0" />
            </Field>
            <Field label="Thực tế (VND)">
              <Input name="actualCost" inputMode="numeric" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Cần trước ngày">
              <Input name="neededByDate" type="date" />
            </Field>
            <Field label="Trạng thái">
              <Select name="status" defaultValue="PLANNED">
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <datalist id="interior-floors">{opts(floors)}</datalist>
          <datalist id="interior-spaces">{opts(spaces)}</datalist>
          <Button type="submit" variant="primary" className="w-full">
            Lưu
          </Button>
        </form>
      )}
    </ModalButton>
  );
}

function EditInteriorItemForm({ row }: { row: InteriorRow }) {
  const parsed = parseInteriorName(row.name);

  return (
    <ModalButton label="Sửa" title={parsed.item} variant="default">
      {(close) => (
        <form
          action={async (fd) => {
            await updateInteriorItem(row.id, fd);
            close();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Tầng">
              <Input name="floor" required defaultValue={parsed.floor} />
            </Field>
            <Field label="Không gian">
              <Input name="space" required defaultValue={parsed.space} />
            </Field>
          </div>
          <Field label="Hạng mục">
            <Input name="item" required defaultValue={parsed.item} />
          </Field>
          <Field label="Kích thước / quy cách ngắn">
            <Input name="spec" defaultValue={parsed.spec} />
          </Field>
          <Field label="Mô tả">
            <Input name="description" defaultValue={row.supplierName ?? ""} />
          </Field>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Dự kiến (VND)">
              <Input name="plannedCost" required inputMode="numeric" defaultValue={String(row.plannedCost)} />
            </Field>
            <Field label="Thực tế (VND)">
              <Input name="actualCost" inputMode="numeric" defaultValue={row.actualCost != null ? String(row.actualCost) : ""} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Field label="Cần trước ngày">
              <Input name="neededByDate" type="date" defaultValue={row.neededByDate?.slice(0, 10) ?? ""} />
            </Field>
            <Field label="Trạng thái">
              <Select name="status" defaultValue={row.status}>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button type="submit" variant="primary" className="w-full">
            Lưu
          </Button>
        </form>
      )}
    </ModalButton>
  );
}

function DeleteInteriorItemButton({ row }: { row: InteriorRow }) {
  const [pending, startTransition] = useTransition();
  const parsed = parseInteriorName(row.name);
  return (
    <Button
      type="button"
      variant="danger"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Xóa "${parsed.item}" khỏi sổ nội thất?`)) return;
        startTransition(async () => deleteInteriorItem(row.id));
      }}
    >
      Xóa
    </Button>
  );
}

function StatusSelect({ row }: { row: InteriorRow }) {
  const [pending, startTransition] = useTransition();
  return (
    <Select
      value={row.status}
      disabled={pending}
      onChange={(e) => startTransition(async () => updateInteriorStatus(row.id, e.target.value))}
      className="min-w-32"
    >
      {STATUS_OPTIONS.map((s) => (
        <option key={s.value} value={s.value}>
          {s.label}
        </option>
      ))}
    </Select>
  );
}

function InteriorRowCard({ row, parsed }: { row: InteriorRow; parsed: ParsedInterior }) {
  const phatSinh = row.actualCost != null ? row.actualCost - row.plannedCost : null;

  return (
    <div className="border border-line rounded-lg px-3 py-2">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[13.5px] leading-snug">{parsed.item}</div>
          <div className="text-xs text-ink-2 leading-snug">
            {parsed.spec && <>{parsed.spec} · </>}
            Dự kiến: <span className="money font-semibold">{fmtVND(row.plannedCost)}</span>
            {row.neededByDate && <> · Cần trước {fmtDate(row.neededByDate)}</>}
          </div>
          {row.supplierName && (
            <div className="text-xs text-muted mt-0.5 leading-snug">
              {row.supplierName}
            </div>
          )}
          {row.actualCost != null && (
            <div className="text-xs mt-0.5">
              <span className="text-ink-2">Thực tế: </span>
              <span className="money font-semibold">{fmtVND(row.actualCost)}</span>
              {phatSinh != null && (
                <span
                  className="font-semibold ml-1"
                  style={{ color: phatSinh > 0 ? "var(--critical)" : phatSinh < 0 ? "var(--good-text)" : undefined }}
                >
                  · Phát sinh {phatSinh > 0 ? "+" : ""}{fmtVND(phatSinh)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 w-[200px] max-sm:w-full">
          <div className="flex items-center gap-2">
            <Tag sev={STATUS_SEV[row.status] ?? "neutral"}>{PURCHASE_STATUS[row.status]}</Tag>
          </div>
          <StatusSelect row={row} />
        </div>

        <div className="flex flex-col gap-1 items-end">
          <EditInteriorItemForm row={row} />
          <DeleteInteriorItemButton row={row} />
        </div>
      </div>
    </div>
  );
}

export function InteriorDashboard({ rows, projectId }: { rows: InteriorRow[]; projectId: string }) {
  const parsedRows = useMemo(() => rows.map((row) => ({ row, parsed: parseInteriorName(row.name) })), [rows]);
  const floors = [...new Set(parsedRows.map((r) => r.parsed.floor))];
  const spaces = [...new Set(parsedRows.map((r) => r.parsed.space))];
  const [floorFilter, setFloorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const filtered = parsedRows.filter((r) => {
    if (floorFilter && r.parsed.floor !== floorFilter) return false;
    if (statusFilter && r.row.status !== statusFilter) return false;
    return true;
  });

  const grouped = floors
    .filter((floor) => !floorFilter || floor === floorFilter)
    .map((floor) => {
      const floorRows = filtered.filter((r) => r.parsed.floor === floor);
      const spaceNames = [...new Set(floorRows.map((r) => r.parsed.space))];
      return { floor, spaces: spaceNames.map((space) => ({ space, items: floorRows.filter((r) => r.parsed.space === space) })) };
    })
    .filter((g) => g.spaces.some((s) => s.items.length > 0));

  const planned = rows.reduce((sum, row) => sum + row.plannedCost, 0);
  const actual = rows.reduce((sum, row) => sum + (row.actualCost ?? 0), 0);
  const installed = rows.filter((row) => row.status === "INSTALLED").length;
  const priced = rows.filter((row) => row.plannedCost > 0).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)} className="max-w-48">
          <option value="">Tất cả tầng</option>
          {floors.map((floor) => (
            <option key={floor} value={floor}>
              {floor}
            </option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="max-w-48">
          <option value="">Tất cả trạng thái</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <div className="ml-auto">
          <AddInteriorItemForm projectId={projectId} floors={floors} spaces={spaces} />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2 max-sm:grid-cols-1">
        <Card title="Tổng dự kiến">
          <p className="text-lg font-bold money">{fmtVND(planned)}</p>
          <p className="text-xs text-muted mt-1">{priced}/{rows.length} hạng mục có giá</p>
        </Card>
        <Card title="Tổng thực tế">
          <p className="text-lg font-bold money">{actual ? fmtVND(actual) : "—"}</p>
        </Card>
        <Card title="Phát sinh">
          <p className="text-lg font-bold money" style={{ color: actual - planned > 0 ? "var(--critical)" : actual > 0 ? "var(--good-text)" : undefined }}>
            {actual ? `${actual - planned > 0 ? "+" : ""}${fmtVND(actual - planned)}` : "—"}
          </p>
        </Card>
        <Card title="Đã lắp đặt">
          <p className="text-lg font-bold">{installed} / {rows.length}</p>
        </Card>
      </div>

      {grouped.map((group) => (
        <Card key={group.floor} title={group.floor}>
          <div className="space-y-5">
            {group.spaces.map(({ space, items }) => {
              const subtotal = items.reduce((sum, it) => sum + it.row.plannedCost, 0);
              return (
                <section key={space}>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <h3 className="font-semibold text-[13.5px]">{space}</h3>
                    <span className="text-xs text-muted money">{fmtVND(subtotal)} · {items.length} hạng mục</span>
                  </div>
                  <div className="space-y-2">
                    {items.map(({ row, parsed }) => (
                      <InteriorRowCard key={row.id} row={row} parsed={parsed} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
}
