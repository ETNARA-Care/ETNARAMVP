import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { Avatar, Button, Modal, useToast } from "@/components/ui";
import { getToken } from "@/auth/token";
import {
  deleteProfilePhoto, getMyProfilePhoto, getProfilePhotoStatus, listCarePhotoGrants, photoErrorMessage, setCarePhotoGrant, uploadProfilePhoto,
  type CarePhotoGrant, type ProfilePhotoStatus,
} from "@/api/profilePhoto";
import { usePhotoUrl } from "./usePhotoUrl";
import { useMyPhotoStatus } from "./useMyPhotoStatus";

/**
 * 219 · Foto de perfil profesional: subir, recortar, cambiar y eliminar. Una sola foto por persona, la misma en Care y en
 * Network. Es opcional: sin foto se muestran las iniciales y no cambia ninguna oportunidad. El recorte se hace en el
 * teléfono (cuadrado, se arrastra y se acerca); el servidor vuelve a validar el contenido y quita todos los metadatos.
 * Con la función apagada en el servidor (404 NOT_AVAILABLE) este bloque no se muestra.
 */
const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";
const OUTPUT = 768;
const MAX_ZOOM = 4;

export function ProfilePhotoEditor({ name, onChanged }: { name: string; onChanged?: () => void }) {
  const { status, off, reload } = useMyPhotoStatus();
  const url = usePhotoUrl(status?.hasPhoto ? getMyProfilePhoto : null, status?.hasPhoto ? status.version : null);
  const [source, setSource] = useState<{ url: string; file: File } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { show } = useToast();

  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);
  if (off || !status) return null;

  async function send(blob: Blob) {
    const token = getToken(); if (!token) return;
    setBusy(true);
    try {
      await uploadProfilePhoto(token, blob);
      show(status?.hasPhoto ? "Foto actualizada" : "Foto añadida", "success");
      setSource(null);
      await reload(); onChanged?.();
    } catch (e) { show(photoErrorMessage(e), "danger"); }
    finally { setBusy(false); }
  }
  async function remove() {
    const token = getToken(); if (!token) return;
    setBusy(true);
    try {
      await deleteProfilePhoto(token);
      show("Foto eliminada. Se mostrarán tus iniciales.", "success");
      setConfirmDelete(false);
      await reload(); onChanged?.();
    } catch (e) { show(photoErrorMessage(e), "danger"); }
    finally { setBusy(false); }
  }

  return (
    <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4" data-testid="profile-photo-editor" aria-label="Foto de perfil">
      <div className="flex items-center gap-4">
        <Avatar name={name} size={72} src={url} />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-[var(--color-text-primary)]">Foto de perfil <span className="font-normal text-[var(--color-text-secondary)]">(opcional)</span></p>
          <p className="text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
            {status.hasPhoto ? "Es la misma en ETNARA Care y en Network." : "Sin foto se muestran tus iniciales."}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={status.hasPhoto ? "secondary" : "primary"} icon={status.hasPhoto ? <Camera size={16} /> : <ImagePlus size={16} />}
          onClick={() => input.current?.click()} loading={busy && !source && !confirmDelete} data-testid="photo-pick">
          {status.hasPhoto ? "Cambiar foto" : "Añadir foto"}
        </Button>
        {status.hasPhoto && <Button size="sm" variant="ghost" icon={<Trash2 size={16} />} onClick={() => setConfirmDelete(true)} data-testid="photo-delete">Eliminar</Button>}
      </div>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" data-testid="photo-input"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setSource({ url: URL.createObjectURL(f), file: f }); }} />
      {status.hasPhoto && <CareGrants refresh={status.version ?? 0} />}
      <p className="text-[length:var(--text-caption)] text-[var(--color-text-secondary)]" data-testid="photo-privacy">
        Nadie la ve hasta que tú lo decides: cada agencia de Care solo si la marcas abajo, y la organización de una oferta de Network solo si lo marcas en esa solicitud.
        Las familias no la ven. Tener foto o no tenerla no cambia tus oportunidades. Quitamos la ubicación y los datos de la cámara.
      </p>
      {source && <CropDialog source={source} busy={busy} onCancel={() => setSource(null)} onDone={(blob) => void send(blob)} />}
      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="¿Eliminar tu foto?" sheetOnMobile
        footer={<div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancelar</Button>
          <Button variant="danger" onClick={() => void remove()} loading={busy} data-testid="photo-delete-confirm">Eliminar foto</Button>
        </div>}>
        <p className="text-[var(--color-text-primary)]">Se borra de ETNARA Care y de Network, y ninguna organización podrá verla: se retiran todas tus autorizaciones, en agencias y en solicitudes. Si después subes otra, tendrás que volver a autorizarla.</p>
      </Modal>
    </section>
  );
}

/**
 * FOTO-219-A · Agencias de Care que pueden ver la foto: una casilla por agencia donde trabaja, desmarcada salvo que la
 * persona la haya autorizado. Es independiente de Network y la contratación no marca nada. Terminar la relación con una
 * agencia la quita de la lista y retira su autorización.
 */
function CareGrants({ refresh }: { refresh: number }) {
  const [agencies, setAgencies] = useState<CarePhotoGrant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { show } = useToast();
  async function load() {
    const token = getToken(); if (!token) return;
    try { setAgencies(await listCarePhotoGrants(token)); setFailed(false); } catch { setFailed(true); }
  }
  useEffect(() => { void load(); }, [refresh]); // eslint-disable-line react-hooks/exhaustive-deps -- recargar al cambiar la foto
  // Si no se pudo cargar, se dice (revisión L4): ocultarlo haría creer que no hay nada autorizado.
  if (failed) {
    return (
      <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3 text-[length:var(--text-small)]" data-testid="care-grants-error">
        <span className="text-[var(--color-text-primary)]">No pudimos cargar tus agencias de Care.</span>
        <Button size="sm" variant="secondary" onClick={() => void load()}>Reintentar</Button>
      </div>
    );
  }
  if (!agencies || agencies.length === 0) return null;
  async function toggle(a: CarePhotoGrant) {
    const token = getToken(); if (!token) return;
    setBusy(a.organizationId);
    try {
      await setCarePhotoGrant(token, a.organizationId, !a.granted);
      show(a.granted ? `${a.organizationName} ya no puede ver tu foto.` : `${a.organizationName} puede ver tu foto.`, "success");
      await load();
    } catch (e) { show(photoErrorMessage(e), "danger"); await load(); }
    finally { setBusy(null); }
  }
  return (
    <fieldset className="flex flex-col gap-1 border-t border-[var(--color-border)] pt-3" data-testid="care-grants">
      <legend className="pb-1 font-medium text-[var(--color-text-primary)]">Agencias de Care que pueden ver tu foto</legend>
      <p className="pb-1 text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Solo su administración y supervisión. Puedes cambiarlo cuando quieras.</p>
      {agencies.map((a) => (
        <label key={a.organizationId} className="flex min-h-11 cursor-pointer items-center gap-3 text-[var(--color-text-primary)]">
          <input type="checkbox" checked={a.granted} disabled={busy !== null} onChange={() => void toggle(a)}
            className="h-5 w-5 shrink-0 accent-[var(--color-navy-800)]" data-testid="care-grant" data-org={a.organizationId} />
          <span className="min-w-0 flex-1">{a.organizationName}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Recorte cuadrado: arrastrar para encuadrar y el control para acercar. Produce un JPEG nuevo (sin metadatos). */
function CropDialog({ source, busy, onCancel, onDone }: { source: { url: string; file: File }; busy: boolean; onCancel: () => void; onDone: (blob: Blob) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const frame = typeof window === "undefined" ? 280 : Math.min(300, window.innerWidth - 64);

  useEffect(() => {
    const el = new Image();
    el.onload = () => {
      const b = frame / Math.min(el.naturalWidth, el.naturalHeight);
      setImg(el); setZoom(1); setPos({ x: (frame - el.naturalWidth * b) / 2, y: (frame - el.naturalHeight * b) / 2 });
    };
    el.onerror = () => setUnreadable(true);
    el.src = source.url;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el encuadre se calcula una vez por imagen
  }, [source.url]);

  const base = img ? frame / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const scale = base * zoom;
  const w = img ? img.naturalWidth * scale : frame, h = img ? img.naturalHeight * scale : frame;
  const clamp = (p: { x: number; y: number }) => ({ x: Math.min(0, Math.max(frame - w, p.x)), y: Math.min(0, Math.max(frame - h, p.y)) });
  // Empieza centrada (al cargar); al acercar se mantiene el centro del encuadre.
  const view = clamp(pos);

  function setZoomCentered(z: number) {
    if (!img) return;
    const cx = (frame / 2 - view.x) / scale, cy = (frame / 2 - view.y) / scale;
    const ns = base * z;
    setZoom(z);
    setPos(clampWith({ x: frame / 2 - cx * ns, y: frame / 2 - cy * ns }, img.naturalWidth * ns, img.naturalHeight * ns));
  }
  const clampWith = (p: { x: number; y: number }, ww: number, hh: number) => ({ x: Math.min(0, Math.max(frame - ww, p.x)), y: Math.min(0, Math.max(frame - hh, p.y)) });
  const down = (e: ReactPointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, px: view.x, py: view.y }; };
  const move = (e: ReactPointerEvent) => { const d = drag.current; if (!d) return; setPos(clamp({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y })); };
  const up = () => { drag.current = null; };

  function save() {
    if (!img) { onDone(source.file); return; } // el navegador no la pudo abrir (p. ej. HEIC en Android): el servidor la recorta al centro
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT; canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d"); if (!ctx) { onDone(source.file); return; }
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    const sx = -view.x / scale, sy = -view.y / scale, side = frame / scale;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, OUTPUT, OUTPUT);
    canvas.toBlob((blob) => onDone(blob ?? source.file), "image/jpeg", 0.9);
  }

  return (
    <Modal open onClose={busy ? () => undefined : onCancel} title="Ajusta tu foto" sheetOnMobile
      footer={<div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancelar</Button>
        <Button onClick={save} loading={busy} disabled={!img && !unreadable} data-testid="photo-save">Guardar foto</Button>
      </div>}>
      {unreadable ? (
        <p className="text-[var(--color-text-primary)]" data-testid="photo-crop-unavailable">Este teléfono no puede mostrar la vista previa de este formato. Si la guardas, se recortará al centro.</p>
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="relative touch-none select-none overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-ivory-100)]" style={{ width: frame, height: frame }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="photo-crop-frame">
            {img && <img src={source.url} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: view.x, top: view.y, width: w, height: h }} />}
            <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" aria-hidden />
          </div>
          <label className="flex w-full items-center gap-3 text-[length:var(--text-small)] text-[var(--color-text-secondary)]">
            <span>Acercar</span>
            <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => setZoomCentered(Number(e.target.value))}
              className="flex-1 accent-[var(--color-navy-800)]" aria-label="Acercar la foto" data-testid="photo-zoom" />
          </label>
          <p className="text-center text-[length:var(--text-caption)] text-[var(--color-text-secondary)]">Arrastra para encuadrar. Usa una foto tuya, sin otras personas.</p>
        </div>
      )}
    </Modal>
  );
}

/** El avatar de la propia persona: su foto si la tiene, si no, las iniciales. `refresh` cambia tras subir o eliminar. */
export function MyProfileAvatar({ name, size = 48, refresh = 0 }: { name: string; size?: number; refresh?: number }) {
  const [status, setStatus] = useState<ProfilePhotoStatus | null>(null);
  useEffect(() => {
    const token = getToken(); if (!token) return;
    getProfilePhotoStatus(token).then(setStatus).catch(() => setStatus(null));
  }, [refresh]);
  const url = usePhotoUrl(status?.hasPhoto ? getMyProfilePhoto : null, status?.hasPhoto ? `${status.version}-${refresh}` : null);
  return <Avatar name={name} size={size} src={url} />;
}
