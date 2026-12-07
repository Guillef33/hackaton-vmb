import { createHash } from "node:crypto";
import { withTenant } from "@/lib/tenant";

/**
 * Storage abstraction for compliance evidence.
 *
 * The pilot driver keeps the bytes in Postgres (`app_files`) so the app works
 * on Vercel without external credentials. The interface is intentionally
 * small: swapping it for S3/R2 only requires changing this file.
 */

export const MAX_FILE_BYTES = 8 * 1024 * 1024;

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export type StoredObject = {
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
};

export type ObjectBody = StoredObject & {
  data: Buffer;
};

export function sha256Hex(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export async function putObject(input: {
  companyId: string;
  fileName: string;
  mimeType: string;
  data: Buffer;
  createdBy?: string | null;
}): Promise<StoredObject> {
  const sizeBytes = input.data.byteLength;

  if (sizeBytes <= 0) {
    throw new Error("El archivo está vacío");
  }
  if (sizeBytes > MAX_FILE_BYTES) {
    throw new Error("El archivo supera el máximo de 8 MB");
  }

  const sha256 = sha256Hex(input.data);

  const row = await withTenant(input.companyId, async (client) => {
    const { rows } = await client.query<{ key: string }>(
      `insert into app_files
         (company_id, file_name, mime_type, size_bytes, sha256, data, created_by)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning key`,
      [
        input.companyId,
        input.fileName,
        input.mimeType,
        sizeBytes,
        sha256,
        input.data,
        input.createdBy ?? null,
      ],
    );

    return rows[0];
  });

  return {
    key: row.key,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes,
    sha256,
  };
}

export async function getObject(
  companyId: string,
  key: string,
): Promise<ObjectBody | null> {
  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<{
      key: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
      sha256: string;
      data: Buffer;
    }>(
      `select key, file_name, mime_type, size_bytes, sha256, data
         from app_files
        where key = $1 and company_id = $2`,
      [key, companyId],
    );

    const row = rows[0];
    if (!row) return null;

    return {
      key: row.key,
      fileName: row.file_name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      sha256: row.sha256,
      data: row.data,
    };
  });
}

export async function deleteObject(
  companyId: string,
  key: string,
): Promise<void> {
  await withTenant(companyId, async (client) => {
    await client.query(
      "delete from app_files where key = $1 and company_id = $2",
      [key, companyId],
    );
  });
}
