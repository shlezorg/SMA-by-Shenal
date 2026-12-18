"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { confirmUploadAction, prepareUploadAction } from "@/app/teacher/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MAX_UPLOAD_BYTES, isUploadType } from "@/modules/teaching/file-rules";

type Status = { kind: "idle" } | { kind: "busy"; step: string } | { kind: "done"; name: string } | { kind: "error"; message: string };

/**
 * Uploads a PDF or image straight to private storage with a short-lived
 * signed URL, then asks the server to check the stored file and attach it.
 */
export function FileUploader({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function upload(file: File) {
    if (!isUploadType(file.type)) return setStatus({ kind: "error", message: "Only PDF, PNG, JPEG and WebP files can be uploaded." });
    if (file.size > MAX_UPLOAD_BYTES) return setStatus({ kind: "error", message: "Files must be 25 MB or smaller." });
    if (file.size === 0) return setStatus({ kind: "error", message: "That file is empty." });

    setStatus({ kind: "busy", step: "Preparing…" });
    const prepared = await prepareUploadAction(lessonId, { name: file.name, type: file.type, size: file.size });
    if (!prepared.ok) return setStatus({ kind: "error", message: prepared.error });

    setStatus({ kind: "busy", step: "Uploading…" });
    let res: Response;
    try {
      res = await fetch(prepared.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
    } catch {
      return setStatus({ kind: "error", message: "The upload could not reach file storage. Check the connection and the storage CORS settings." });
    }
    if (!res.ok) return setStatus({ kind: "error", message: `File storage refused the upload (status ${res.status}).` });

    setStatus({ kind: "busy", step: "Checking the file…" });
    const confirmed = await confirmUploadAction(lessonId, { key: prepared.key, originalName: file.name });
    if (!confirmed.ok) return setStatus({ kind: "error", message: confirmed.error ?? "The file could not be attached." });

    setStatus({ kind: "done", name: file.name });
    if (input.current) input.current.value = "";
    router.refresh();
  }

  const busy = status.kind === "busy";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          aria-label="Choose a PDF or image to upload"
          disabled={busy}
          className="text-sm file:mr-3 file:h-9 file:cursor-pointer file:rounded-[var(--radius-control)] file:border file:border-brand-600 file:bg-white file:px-3 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-50"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
        {busy && (
          <span className="text-sm text-ink-600" role="status">
            {status.step}
          </span>
        )}
        {status.kind === "done" && (
          <span className="text-sm font-medium text-success-700" role="status">
            {status.name} was added.
          </span>
        )}
      </div>
      <p className="text-xs text-ink-500">PDF, PNG, JPEG or WebP, up to 25 MB. Files are private: only students with access to this lesson can open them.</p>
      {status.kind === "error" && (
        <div className="flex flex-col gap-2">
          <Alert tone="danger" title={status.message} />
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setStatus({ kind: "idle" })}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}
