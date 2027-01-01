"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import type { PurchaseStatus } from "@prisma/client";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const numOrNull = (fd: FormData, k: string) => {
  const v = str(fd, k).replace(/[.,\s]/g, "");
  return v === "" ? null : Number(v);
};
const dateOrNull = (fd: FormData, k: string) => (str(fd, k) ? new Date(str(fd, k)) : null);

function revalidate() {
  revalidatePath("/interior");
  revalidatePath("/cashflow");
  revalidatePath("/");
}

function buildName(fd: FormData) {
  const floor = str(fd, "floor");
  const space = str(fd, "space");
  const item = str(fd, "item");
  const spec = str(fd, "spec");
  return `${floor} - ${space} - ${item}${spec ? ` | ${spec}` : ""}`;
}

export async function createInteriorItem(projectId: string, fd: FormData) {
  await requireUser();
  await prisma.ownerPurchaseItem.create({
    data: {
      projectId,
      category: "LOOSE_FURNITURE",
      name: buildName(fd),
      plannedCost: numOrNull(fd, "plannedCost") ?? 0,
      actualCost: numOrNull(fd, "actualCost"),
      supplierName: str(fd, "description") || null,
      neededByDate: dateOrNull(fd, "neededByDate"),
      deliveredAt: ["DELIVERED", "INSTALLED"].includes(str(fd, "status")) ? new Date() : null,
      status: (str(fd, "status") || "PLANNED") as PurchaseStatus,
    },
  });
  revalidate();
}

export async function updateInteriorItem(itemId: string, fd: FormData) {
  await requireUser();
  const status = (str(fd, "status") || "PLANNED") as PurchaseStatus;
  await prisma.ownerPurchaseItem.update({
    where: { id: itemId },
    data: {
      name: buildName(fd),
      plannedCost: numOrNull(fd, "plannedCost") ?? 0,
      actualCost: numOrNull(fd, "actualCost"),
      supplierName: str(fd, "description") || null,
      neededByDate: dateOrNull(fd, "neededByDate"),
      deliveredAt: ["DELIVERED", "INSTALLED"].includes(status) ? new Date() : null,
      status,
    },
  });
  revalidate();
}

export async function updateInteriorStatus(itemId: string, status: string) {
  await requireUser();
  await prisma.ownerPurchaseItem.update({
    where: { id: itemId },
    data: {
      status: status as PurchaseStatus,
      deliveredAt: ["DELIVERED", "INSTALLED"].includes(status) ? new Date() : null,
    },
  });
  revalidate();
}

export async function deleteInteriorItem(itemId: string) {
  await requireUser();
  await prisma.document.updateMany({
    where: { ownerPurchaseItemId: itemId },
    data: { ownerPurchaseItemId: null },
  });
  await prisma.ownerPurchaseItem.delete({ where: { id: itemId } });
  revalidate();
}
