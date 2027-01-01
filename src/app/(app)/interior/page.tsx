import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDefaultProject } from "@/services/dashboard.service";
import { Card, EmptyState } from "@/components/ui";
import { InteriorDashboard, type InteriorRow } from "./forms";
import { InteriorTabs } from "./InteriorTabs";

export const dynamic = "force-dynamic";

export default async function InteriorPage() {
  await requireUser();
  const project = await getDefaultProject();

  if (!project) {
    return (
      <Card>
        <EmptyState title="Chưa có dự án" sub="Tạo dự án ở trang Hợp đồng trước" />
      </Card>
    );
  }

  const items = await prisma.ownerPurchaseItem.findMany({
    where: {
      projectId: project.id,
      category: "LOOSE_FURNITURE",
      OR: [
        { name: { startsWith: "Tầng 1 - " } },
        { name: { startsWith: "Tầng 2 - " } },
        { name: { startsWith: "Tầng 3 - " } },
        { name: { startsWith: "Tầng tum - " } },
      ],
    },
    orderBy: [{ neededByDate: "asc" }, { name: "asc" }],
  });

  const rows: InteriorRow[] = items.map((item) => ({
    id: item.id,
    name: item.name,
    plannedCost: Number(item.plannedCost),
    actualCost: item.actualCost != null ? Number(item.actualCost) : null,
    supplierName: item.supplierName,
    neededByDate: item.neededByDate?.toISOString() ?? null,
    status: item.status,
  }));

  return (
    <div className="space-y-3">
      <InteriorTabs />
      <header className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-bold">🪑 Nội thất — {project.name}</h1>
        <span className="text-xs text-muted">{rows.length} hạng mục theo tầng / không gian</span>
      </header>

      {rows.length === 0 ? (
        <Card>
          <EmptyState title="Chưa có hạng mục nội thất" sub="Thêm nội thất theo tầng để quản lý chi phí, giao hàng và lắp đặt" />
        </Card>
      ) : (
        <InteriorDashboard rows={rows} projectId={project.id} />
      )}
    </div>
  );
}
