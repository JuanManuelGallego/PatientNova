import { resizeToBase64, ImageFormat } from "@/src/utils/AvatarHelper";

export interface ImageUploadOptions {
  /** Maximum file size in bytes. Defaults to 5 MB. */
  maxBytes?: number;
  /** Longest output edge in pixels. */
  maxSide?: number;
  /** Output format. Defaults to "image/jpeg". */
  format?: ImageFormat;
}

export class ImageUploadError extends Error {
  constructor(public readonly kind: "tooLarge" | "notImage") {
    super(kind);
  }
}

/**
 * Validate an image File (type + size) and return a resized base64 data URL.
 * Throws {@link ImageUploadError} with the kind of problem on failure.
 */
export async function readAndResizeImage(
  file: File,
  opts: ImageUploadOptions = {},
): Promise<string> {
  const {
    maxBytes = 5 * 1024 * 1024,
    maxSide = 256,
    format = "image/jpeg",
  } = opts;

  if (file.size > maxBytes) {
    throw new ImageUploadError("tooLarge");
  }
  if (!file.type.startsWith("image/")) {
    throw new ImageUploadError("notImage");
  }

  return resizeToBase64(file, maxSide, format);
}
