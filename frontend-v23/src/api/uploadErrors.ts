import type { ApiError } from "./client";

/**
 * Auditoría de seguridad 8-dic-2026 (punto 12): el servidor decide el tipo del archivo por su contenido y rechaza lo
 * que no es un documento válido. Mensajes claros para cada rechazo, sin detalles técnicos.
 */
const MESSAGES: Record<string, string> = {
  UPLOAD_TYPE_NOT_ALLOWED: "Ese tipo de archivo no se acepta. Sube un PDF, una foto (JPG o PNG) o, donde se permita, un Word .docx.",
  UPLOAD_TYPE_MISMATCH: "El archivo no es lo que dice su nombre. Ábrelo y vuelve a guardarlo como PDF o imagen.",
  UPLOAD_FILE_EMPTY: "El archivo está vacío.",
  UPLOAD_FILE_TOO_LARGE: "El archivo pesa más de 10 MB. Redúcelo e intenta de nuevo.",
  FILE_TOO_LARGE: "El archivo pesa más de 10 MB. Redúcelo e intenta de nuevo.",
  UPLOAD_FILE_UNREADABLE: "No pudimos leer el archivo. Puede estar dañado.",
  UPLOAD_IMAGE_TOO_SMALL: "La imagen es demasiado pequeña para leerse.",
  UPLOAD_PDF_ENCRYPTED: "El PDF está protegido con contraseña. Guárdalo sin protección e intenta de nuevo.",
  UPLOAD_PDF_ACTIVE_CONTENT: "El PDF contiene elementos activos (scripts o archivos incrustados) y no se acepta por seguridad. Imprímelo a PDF e intenta de nuevo.",
  UPLOAD_PDF_MALFORMED: "El PDF está dañado o incompleto.",
  UPLOAD_COMPRESSION_LIMIT: "El archivo no se acepta por seguridad (compresión excesiva).",
  UPLOAD_DOCX_MALFORMED: "El Word no es un .docx válido. Guárdalo de nuevo como .docx o como PDF.",
  UPLOAD_DOCX_ACTIVE_CONTENT: "El Word contiene macros u objetos incrustados y no se acepta por seguridad. Guárdalo como .docx sin macros o como PDF.",
  UPLOAD_BUSY: "Estamos procesando muchos archivos. Intenta de nuevo en unos segundos.",
};

export function uploadErrorMessage(error: unknown, fallback: string): string {
  const code = (error as ApiError | undefined)?.code;
  return (code && MESSAGES[code]) || fallback;
}
