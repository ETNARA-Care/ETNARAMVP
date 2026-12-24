/**
 * DUET-B-013: the metadata of a resident or establishment document (title, notes, file name, dates) travels in a
 * request header as base64url JSON, never in the URL, so it does not end up in proxy logs or browser history.
 */
export const DOCUMENT_METADATA_HEADER = "X-Document-Metadata";

export function documentMetadataHeader(meta: Record<string, string | undefined>): Record<string, string> {
  const clean = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined && v !== ""));
  const bytes = new TextEncoder().encode(JSON.stringify(clean));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64url = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { [DOCUMENT_METADATA_HEADER]: b64url };
}
