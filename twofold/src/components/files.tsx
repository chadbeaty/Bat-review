"use client";
import { useEffect, useRef, useState } from "react";
import type { FileRow } from "@/lib/data/types";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, useToast } from "./ui";

/*
  Photos and documents on projects and saved information. Photos are resized on the phone before upload (faster,
  smaller, and strips the camera's location data); PDFs go up as they are. Files sit in private storage and open
  through links that expire after ten minutes.
*/

export const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const MAX = 10 * 1024 * 1024;

async function shrink(file: File, maxSide: number, quality: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  return out && out.size < file.size ? out : file;
}

export function useUpload(entity: "project" | "info", entityId: string) {
  const { store, insert, mode } = useHousehold();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    try {
      for (const file of [...list].slice(0, 6)) {
        if (!ACCEPT.split(",").includes(file.type)) {
          toast({ text: `${file.name} isn't a photo or PDF.`, tone: "error" });
          continue;
        }
        const blob = await shrink(file, mode === "demo" ? 900 : 2000, mode === "demo" ? 0.6 : 0.82);
        if (blob.size > (mode === "demo" ? 600_000 : MAX)) {
          toast({ text: mode === "demo" ? `${file.name} is too big for the demo. Sign up to keep real documents.` : `${file.name} is over 10 MB.`, tone: "error" });
          continue;
        }
        const id = crypto.randomUUID();
        const ext = blob.type === "application/pdf" ? "pdf" : blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : blob.type === "image/heic" ? "heic" : "jpg";
        const path = `${store.householdId}/${id}.${ext}`;
        await store.putFile(path, blob);
        insert("files", { id, entity, entity_id: entityId, path, name: file.name.slice(0, 200), mime: blob.type, size: blob.size });
      }
    } catch (e) {
      toast({ text: e instanceof Error ? e.message : "That upload didn't work.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  return { upload, busy };
}

function Thumb({ f, onRemove }: { f: FileRow; onRemove: () => void }) {
  const { store } = useHousehold();
  const [url, setUrl] = useState<string | null>(null);
  const isImage = f.mime.startsWith("image/") && f.mime !== "image/heic";
  useEffect(() => {
    let live = true;
    if (isImage) store.fileUrl(f.path).then((u) => live && setUrl(u)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [f.path, isImage, store]);
  async function open() {
    try {
      const u = await store.fileUrl(f.path);
      const w = window.open();
      if (w) {
        w.opener = null;
        w.location.href = u;
      }
    } catch {
      /* the toast-free path: nothing to open */
    }
  }
  return (
    <li className="group relative">
      <button onClick={open} className="block h-20 w-20 overflow-hidden rounded-md border border-crease bg-paper-2" aria-label={`Open ${f.name}`}>
        {isImage && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full flex-col items-center justify-center gap-1 px-1 text-[10.5px] text-ink-3">
            <Icon name={f.mime === "application/pdf" ? "note" : "photo"} size={20} />
            <span className="w-full truncate text-center">{f.name}</span>
          </span>
        )}
      </button>
      <button onClick={onRemove} className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-crease bg-paper text-ink-3 hover:text-alert" aria-label={`Remove ${f.name}`}>
        <Icon name="x" size={12} />
      </button>
    </li>
  );
}

export function Attachments({ entity, entityId, label = "Photos and documents" }: { entity: "project" | "info"; entityId: string; label?: string }) {
  const { snap, update } = useHousehold();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const { upload, busy } = useUpload(entity, entityId);
  const files = snap.files.filter((f) => f.entity === entity && f.entity_id === entityId);
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[13px] text-ink-3">{label}</h3>
        <Button size="sm" tone="line" icon="clip" busy={busy} onClick={() => input.current?.click()}>
          Attach
        </Button>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => {
          void upload(e.target.files);
          e.target.value = "";
        }} data-testid={`attach-${entity}`} />
      </div>
      {files.length ? (
        <ul className="flex flex-wrap gap-3">
          {files.map((f) => (
            <Thumb
              key={f.id}
              f={f}
              onRemove={() => {
                update("files", f, { deleted_at: new Date().toISOString() });
                toast({ text: "Removed.", tone: "ok", action: { label: "Undo", run: () => update("files", { ...f, deleted_at: "x" }, { deleted_at: null }) } });
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-4">Receipts, manuals, before-and-after photos. Only your household can open them.</p>
      )}
    </section>
  );
}
