import type { MeOrganization } from "@/api/organizationContext";

/**
 * N3 · productos de la organización (backend 197: `GET /me` → `products: ["CARE" | "NETWORK"]`).
 * Una sola identidad y una sola organización, contrate lo que contrate: los productos solo deciden qué portal se abre.
 *
 *   unknown → el backend no envió `products` (versión anterior): se trata como solo Care, cerrado por defecto.
 *   known   → lo que dice el servidor. Sin NETWORK no hay sección Network; sin CARE se abre el portal solo Network.
 *
 * El servidor vuelve a comprobarlo en cada ruta (403 PRODUCT_NOT_AVAILABLE): esto solo elige la pantalla.
 */
export type OrgProducts = { status: "unknown" } | { status: "known"; care: boolean; network: boolean };

export function orgProducts(org: Pick<MeOrganization, "products"> | null | undefined): OrgProducts {
  const p = org?.products;
  if (!Array.isArray(p)) return { status: "unknown" };
  return { status: "known", care: p.includes("CARE"), network: p.includes("NETWORK") };
}

/**
 * Organización sin Care: el portal de agencias no sirve (todas sus pantallas responden 403); se abre /organizacion/network.
 * Incluye `products: []` (Network desactivado y sin Care): allí se explica que Network está desactivado, en vez de un
 * portal de Care roto. Con el campo ausente (backend anterior) no se decide nada: se queda el portal de siempre.
 */
export function isNetworkOnly(org: Pick<MeOrganization, "products"> | null | undefined): boolean {
  const p = orgProducts(org);
  return p.status === "known" && !p.care;
}

/** La organización tiene Network y la persona es su administración (el único rol que admite el backend, 198). */
export function canAdministerNetwork(org: Pick<MeOrganization, "products" | "type"> | null | undefined, roles: string[]): boolean {
  const p = orgProducts(org);
  return p.status === "known" && p.network && roles.includes("ORGANIZATION_ADMIN") && org?.type !== "INDEPENDENT_PROVIDER";
}

export const NETWORK_ONLY_BASE = "/organizacion/network";
export const AGENCY_NETWORK_BASE = "/agency/network";
