import { createContext, useContext } from "react";
import { NO_CAPABILITIES, type CentralCapabilities } from "@/api/networkCentralRules";

/**
 * N5A: lo que admite el backend (GET /platform/network/settings → capabilities). Se lee una vez en la sección Network.
 * Sin capacidades (backend anterior, o si la lectura falla) todo se comporta exactamente como en N4.
 */
export const CentralCapabilitiesContext = createContext<CentralCapabilities>(NO_CAPABILITIES);
export const useCentralCapabilities = () => useContext(CentralCapabilitiesContext);
/** Vuelve a leer las capacidades (p. ej. si el servidor pide un motivo que esta pantalla no sabía que hacía falta). */
export const CentralCapabilitiesReloadContext = createContext<() => void>(() => undefined);
export const useReloadCentralCapabilities = () => useContext(CentralCapabilitiesReloadContext);
