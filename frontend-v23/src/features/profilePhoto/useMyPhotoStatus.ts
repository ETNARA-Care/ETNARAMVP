import { useCallback, useEffect, useState } from "react";
import { getToken } from "@/auth/token";
import { getProfilePhotoStatus, isPhotoOff, type ProfilePhotoStatus } from "@/api/profilePhoto";

/** 219 · Estado de la propia foto. `off` = la función está apagada en el servidor (no se muestra nada de la foto). */
export function useMyPhotoStatus() {
  const [status, setStatus] = useState<ProfilePhotoStatus | null>(null);
  const [off, setOff] = useState(false);
  const reload = useCallback(async () => {
    const token = getToken(); if (!token) return;
    try { setStatus(await getProfilePhotoStatus(token)); setOff(false); } catch (e) { if (isPhotoOff(e)) setOff(true); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { status, off, reload };
}
