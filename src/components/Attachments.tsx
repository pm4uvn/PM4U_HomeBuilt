"use client";

import { useActionState, useRef } from "react";
import { PreviewButton } from "@/components/FilePreview";
import { Button } from "@/components/ui";
import type { UploadPhotosState } from "@/lib/documents";

export type AttachmentMedia = { id: string; url: string; title: string };

type UploadAction = (entityId: string, projectId: string, prev: UploadPhotosState, fd: FormData) => Promise<UploadPhotosState>;

/**
 * Ảnh hiện trường/bằng chứng gắn vào 1 thực thể bất kỳ (nhật ký, WBS, checklist, rủi ro, issue, bảo hành) —
 * generic, tham số hóa qua uploadAction/onDelete giống VoiceNotes, dùng chung cho mọi nguồn "Việc cần làm"
 * thay vì viết lại 1 component riêng cho từng loại thực thể.
 */
export function EntityPhotos({
  entityId,
  projectId,
  photos,
  uploadAction,
  onDelete,
}: {
  entityId: string;
  projectId: string;
  photos: AttachmentMedia[];
  uploadAction: UploadAction;
  onDelete: (id: string) => void;
}) {
  const [state, action, pending] = useActionState<UploadPhotosState, FormData>(
    (prev, fd) => uploadAction(entityId, projectId, prev, fd),
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="mt-1">
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {photos.map((p, i) => (
            <div key={p.id} className="relative group shrink-0">
              <PreviewButton
                url={p.url}
                mimeType="image/jpeg"
                title={p.title}
                siblings={photos.map((x) => ({ url: x.url, mimeType: "image/jpeg", title: x.title }))}
                index={i}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.title} className="w-14 h-14 object-cover rounded border border-line cursor-pointer" />
              </PreviewButton>
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Xóa ảnh "${p.title}"?`)) onDelete(p.id);
                }}
                className="absolute -top-1.5 -right-1.5 bg-critical text-white rounded-full w-4 h-4 text-[10px] leading-4 opacity-0 group-hover:opacity-100"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <form ref={formRef} action={action}>
        <input
          ref={inputRef}
          type="file"
          name="files"
          accept="image/*"
          multiple
          className="hidden"
          onChange={() => formRef.current?.requestSubmit()}
        />
        <Button
          type="button"
          variant="default"
          className="!py-1 !px-2 text-xs"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
        >
          {pending ? "Đang tải..." : "+ Ảnh"}
        </Button>
      </form>
      {state.error && <p className="text-critical text-xs mt-1">{state.error}</p>}
    </div>
  );
}

/** Tên tệp rút gọn để hiện trong danh sách — giữ phần mở rộng, cắt phần giữa nếu quá dài */
function shortName(name: string, max = 24) {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > -1 ? name.slice(dot) : "";
  return `${name.slice(0, max - ext.length - 1)}…${ext}`;
}

/**
 * Tệp tài liệu bất kỳ (PDF/Word/Excel/ảnh...) gắn vào 1 thực thể — khác EntityPhotos ở chỗ không giới
 * hạn định dạng (accept mở, không chỉ ảnh) và hiển thị dạng danh sách tên tệp + tải xuống thay vì thumbnail.
 */
export function EntityFiles({
  entityId,
  projectId,
  files: attachedFiles,
  uploadAction,
  onDelete,
}: {
  entityId: string;
  projectId: string;
  files: AttachmentMedia[];
  uploadAction: UploadAction;
  onDelete: (id: string) => void;
}) {
  const [state, action, pending] = useActionState<UploadPhotosState, FormData>(
    (prev, fd) => uploadAction(entityId, projectId, prev, fd),
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="mt-1">
      {attachedFiles.length > 0 && (
        <div className="flex flex-col gap-1 mb-1.5">
          {attachedFiles.map((f) => (
            <div key={f.id} className="flex items-center gap-1.5 group text-xs">
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand hover:underline"
                title={f.title}
              >
                📄 {shortName(f.title)}
              </a>
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Xóa tệp "${f.title}"?`)) onDelete(f.id);
                }}
                className="text-critical opacity-0 group-hover:opacity-100"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <form ref={formRef} action={action}>
        <input
          ref={inputRef}
          type="file"
          name="files"
          multiple
          className="hidden"
          onChange={() => formRef.current?.requestSubmit()}
        />
        <Button
          type="button"
          variant="default"
          className="!py-1 !px-2 text-xs"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
        >
          {pending ? "Đang tải..." : "+ Tệp"}
        </Button>
      </form>
      {state.error && <p className="text-critical text-xs mt-1">{state.error}</p>}
    </div>
  );
}
