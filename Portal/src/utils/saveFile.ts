import { isIosHomeScreenApp } from "@/src/utils/standalone";

export type SaveFileResult = "shared" | "downloaded" | "cancelled" | "needs-tap";

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function saveFile(blob: Blob, filename: string): Promise<SaveFileResult> {
  if (!isIosHomeScreenApp()) {
    downloadBlob(blob, filename);
    return "downloaded";
  }
  const file = new File([ blob ], filename, { type: blob.type });
  if (typeof navigator.share !== "function" || !navigator.canShare?.({ files: [ file ] })) {
    downloadBlob(blob, filename);
    return "downloaded";
  }
  try {
    await navigator.share({ files: [ file ] });
    return "shared";
  } catch (err) {
    const name = err instanceof DOMException ? err.name : undefined;
    if (name === "AbortError") return "cancelled";
    if (name === "NotAllowedError") return "needs-tap";
    downloadBlob(blob, filename);
    return "downloaded";
  }
}
