import { apiClient } from "./client";
import { documentMetadataHeader } from "./documentMetadata";
export interface EstablishmentDocument{id:string;document_type:string;title:string;file_name:string;content_type:string;size_bytes:number;issued_on:string|null;expires_on:string|null;/** 150: estado explícito del vencimiento. */expiry_status?:"date"|"not_applicable"|"not_informed";expiry_not_applicable?:boolean;notes:string|null;review_status:"pending"|"approved"|"rejected";reviewed_by_user_id:string|null;reviewed_at:string|null;review_reason:string|null;created_at:string;archived_at?:string|null;is_current?:boolean;/** D4: versión creada al corregir fechas (mismo archivo). */dates_corrected?:boolean;}
const base=(o:string,e:string)=>`/organizations/${o}/establishments/${e}/documents`;
export function listEstablishmentDocuments(o:string,e:string,t:string):Promise<{documents:EstablishmentDocument[]}>{return apiClient.get(base(o,e),t);}
export function listEstablishmentDocumentHistory(o:string,e:string,t:string,documentType?:string):Promise<{documents:EstablishmentDocument[]}>{const q=documentType?`?documentType=${encodeURIComponent(documentType)}`:"";return apiClient.get(`/organizations/${o}/establishments/${e}/documents-history${q}`,t);}
export function uploadEstablishmentDocument(o:string,e:string,t:string,file:File,meta:{documentType:string;title:string;issuedOn?:string;expiresOn?:string;notes?:string}){return apiClient.postBinary<{document:EstablishmentDocument}>(base(o,e),file,file.type||"application/octet-stream",t,documentMetadataHeader({documentType:meta.documentType,title:meta.title,fileName:file.name,issuedOn:meta.issuedOn,expiresOn:meta.expiresOn,notes:meta.notes}));}
export function reviewEstablishmentDocument(o:string,e:string,d:string,t:string,status:"approved"|"rejected",reason?:string):Promise<{document:EstablishmentDocument}>{return apiClient.patch(`${base(o,e)}/${d}/review`,{status,...(reason?{reason}:{})},t);}
export function getEstablishmentDocumentDownload(o:string,e:string,d:string,t:string):Promise<{url:string}>{return apiClient.get(`${base(o,e)}/${d}/download`,t);}
export function archiveEstablishmentDocument(o:string,e:string,d:string,t:string){return apiClient.delete(`${base(o,e)}/${d}`,t);}

/** D4: corrige fechas sin volver a cargar el archivo. Crea una versión nueva y conserva el historial.
 * expiresOn: "YYYY-MM-DD", "none" (sin vencimiento aplicable) o null (no informado). */
export function correctEstablishmentDocumentDates(o:string,e:string,d:string,t:string,dates:{issuedOn?:string|null;expiresOn?:string|null}):Promise<{document:EstablishmentDocument;changed:boolean}>{return apiClient.post(`${base(o,e)}/${d}/dates`,dates,t);}
