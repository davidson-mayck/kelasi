import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./crypto";

/**
 * File storage, never the database. With BLOB_READ_WRITE_TOKEN: Vercel Blob (random, unguessable path).
 * Without it: local directory STORAGE_DIR (development and tests). Files are only served to signed-in
 * users through /api/admin/fichiers, so their URLs never appear on public pages.
 */
export type StoredFile = { key: string; type: string; size: number; name: string };

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const localDir = () => path.resolve(process.env.STORAGE_DIR ?? ".data/uploads");

export async function putFile(data: Buffer, type: string, name: string): Promise<StoredFile> {
  const ext = type === "application/pdf" ? "pdf" : type === "image/webp" ? "webp" : "jpg";
  const key = `kelasi/${randomToken(24)}.${ext}`;
  if (useBlob()) {
    const { put } = await import("@vercel/blob");
    const r = await put(key, data, { access: "public", contentType: type, addRandomSuffix: false });
    return { key: r.url, type, size: data.length, name };
  }
  const file = path.join(localDir(), key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return { key, type, size: data.length, name };
}

export async function getFile(key: string): Promise<Buffer> {
  if (key.startsWith("https://")) {
    const res = await fetch(key);
    if (!res.ok) throw new Error("file not found");
    return Buffer.from(await res.arrayBuffer());
  }
  const file = path.join(localDir(), key);
  if (!file.startsWith(localDir() + path.sep)) throw new Error("invalid key");
  return readFile(file);
}

/** Server-side type check by magic bytes; the browser-declared type is not trusted. */
export function sniffType(b: Buffer): "image/jpeg" | "image/webp" | "application/pdf" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.length > 4 && b.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

export const MAX_PHOTO_BYTES = 500 * 1024;
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
