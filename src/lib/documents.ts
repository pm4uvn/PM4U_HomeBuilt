import { prisma } from "@/lib/prisma";
import { uploadToStorage, removeFromStorage } from "@/lib/storage";
import type { DocType, Prisma } from "@prisma/client";

export interface UploadPhotosState {
  error?: string;
  ok?: boolean;
}

/**
 * Tải nhiều tệp lên và gắn vào đúng 1 quan hệ của Document (VD { milestoneTaskId: "..." }) — dùng chung
 * cho mọi loại đính kèm (ảnh hiện trường, ghi âm, tệp tài liệu) trên mọi nguồn "Việc cần làm".
 * emptyMsg khác nhau theo ngữ cảnh gọi (VD "Chưa chọn ảnh nào" / "Chưa có bản ghi âm nào" / "Chưa chọn tệp nào").
 */
export async function uploadEntityFiles(
  fkData: Record<string, string>,
  projectId: string,
  docType: DocType,
  fd: FormData,
  emptyMsg: string,
): Promise<UploadPhotosState> {
  try {
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) return { error: emptyMsg };
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) return { error: `File "${file.name}" vượt quá 20MB` };
    }
    for (const file of files) {
      const path = await uploadToStorage(file, projectId);
      await prisma.document.create({
        data: {
          projectId,
          docType,
          title: file.name,
          fileUrl: path,
          mimeType: file.type || null,
          fileSize: file.size,
          ...fkData,
        } as Prisma.DocumentUncheckedCreateInput,
      });
    }
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Lỗi không xác định" };
  }
}

/** Xóa 1 Document đã gắn (ảnh/ghi âm/tệp) — xóa cả file trong storage, tránh mồ côi. Dùng chung cho mọi nguồn. */
export async function deleteEntityFile(id: string) {
  const doc = await prisma.document.findUniqueOrThrow({ where: { id } });
  await prisma.document.delete({ where: { id } });
  await removeFromStorage(doc.fileUrl);
}
