"""
N4 · backend FICTICIO en el navegador (N4_FICTICIO). Todos los datos son inventados y viven solo aquí, fuera de src/.
Imita, para las rutas de ETNARA Central, las reglas de la migración 198 (commit 84aeac1) y la lectura de productos (197):
  app_platform_network_offer_action, app_platform_network_review_report, verify / revoke / identity, settings, offers, flags.
No es el backend: el comportamiento autorizado de verdad lo decide N1. Cada petición queda registrada (método, ruta, cuerpo).
"""
import base64
import copy
import json
import os
import re
from datetime import date, datetime, timedelta, timezone

API = "https://api.capturas.invalid"
TOKEN = "token-ficticio-n4"
CORS = {"access-control-allow-origin": "*", "cache-control": "no-store"}
# Reloj del servidor ficticio (fijo): las reglas de tiempo de 198 se aplican contra él, nunca contra el del navegador.
NOW = datetime(2026, 12, 14, 23, 0, tzinfo=timezone.utc)
TODAY_PR = date(2026, 12, 14)


def uid(n):
    return f"00000000-0000-4000-8000-{n:012d}"


def ts(v):
    return datetime.fromisoformat(v.replace("Z", "+00:00")) if v else None


ORG_A, ORG_B, ORG_C, ORG_I, ORG_K = uid(10), uid(20), uid(30), uid(40), uid(50)
ORGS = [
    {"id": ORG_A, "name": "Agencia Ficticia Cuidar Bien", "organization_type": "HOME_CARE_AGENCY", "status": "active", "created_at": "2026-01-10T12:00:00Z"},
    {"id": ORG_B, "name": "Hogar Ficticio Solo Network", "organization_type": "RESIDENTIAL_CARE_HOME", "status": "active", "created_at": "2026-02-10T12:00:00Z"},
    {"id": ORG_C, "name": "Agencia Ficticia Sin Identidad", "organization_type": "HOME_CARE_AGENCY", "status": "active", "created_at": "2026-03-10T12:00:00Z"},
    {"id": ORG_I, "name": "Cuidadora Independiente Ficticia", "organization_type": "INDEPENDENT_PROVIDER", "status": "active", "created_at": "2026-04-10T12:00:00Z"},
    {"id": ORG_K, "name": "Agencia Ficticia Solo Care", "organization_type": "HOME_CARE_AGENCY", "status": "active", "created_at": "2026-05-10T12:00:00Z"},
]
NAME = {o["id"]: o["name"] for o in ORGS}
PRODUCTS = {ORG_A: (True, True), ORG_B: (False, True), ORG_C: (True, True), ORG_I: (True, False), ORG_K: (True, False)}


def offer(n, org, status, **over):
    base = {"id": uid(100 + n), "organizationId": org, "organizationName": NAME[org], "status": status, "title": f"Oferta ficticia {n}",
            "municipality": "Ponce", "startsAt": "2027-01-10T02:00:00Z", "payType": "HOURLY", "payAmountCents": 1800, "seats": 2,
            "applications": 0, "pendingReports": 0, "pausedReason": None, "publishedAt": f"2026-12-{1 + n % 12:02d}T12:00:00Z",
            "expiresAt": "2027-01-09T22:00:00Z", "_closedReason": None, "_accepted": 0}
    base.update(over)
    return base


def seed():
    past = {"startsAt": "2026-12-13T02:00:00Z", "expiresAt": "2026-12-12T22:00:00Z"}
    offers = [
        offer(1, ORG_A, "PUBLISHED", title="Cuidado nocturno en Ponce", applications=4),
        offer(2, ORG_A, "PUBLISHED", title="Acompañante de tarde en Juana Díaz", municipality="Juana Díaz", applications=2),
        offer(3, ORG_A, "PAUSED", pausedReason="REPORTS", title="Acompañante en Caguas", municipality="Caguas", applications=3, payType="PER_SHIFT", payAmountCents=4000),
        offer(4, ORG_B, "PAUSED", pausedReason="CENTRAL", title="Relevo de fin de semana en Guaynabo", municipality="Guaynabo", applications=1),
        offer(5, ORG_A, "PAUSED", pausedReason="CENTRAL", title="Turno ya vencido retenido", municipality="Yauco", applications=1, **past),
        offer(6, ORG_C, "PAUSED", pausedReason="IDENTITY", title="Asistente en centro diurno", municipality="Mayagüez", applications=0),
        offer(7, ORG_B, "FILLED", title="Turno de mañana cubierto", municipality="Guaynabo", seats=1, applications=3),
        offer(8, ORG_A, "CLOSED", title="Cerrada por la organización", municipality="Arecibo", applications=2, _closedReason="ORGANIZATION"),
        offer(9, ORG_B, "CLOSED", title="Cerrada antes por ETNARA", municipality="Bayamón", applications=1, _closedReason="CENTRAL"),
        offer(10, ORG_A, "EXPIRED", title="Vencida con una aceptación", municipality="Ponce", applications=1, _accepted=1, **past),
        offer(11, ORG_B, "EXPIRED", title="Vencida sin aceptaciones", municipality="Guaynabo", applications=2, _accepted=0, **past),
        offer(12, ORG_B, "PAUSED", pausedReason="REPORTS", title="Retenida por reportes y ya vencida", municipality="Carolina", applications=1, **past),
    ]
    reports = [
        {"id": uid(301), "offerId": uid(102), "reason": "PERSONAL_DATA", "status": "PENDING", "countsForPause": False, "_reporter": "r1", "createdAt": "2026-12-14T15:12:00Z",
         "note": "Pedían el seguro social por WhatsApp. Si necesitan algo me escriben a carmen.ficticia@example.invalid o al 787-555-0101."},
        {"id": uid(302), "offerId": uid(103), "reason": "ASKS_FOR_MONEY", "status": "PENDING", "countsForPause": True, "_reporter": "r2", "createdAt": "2026-12-14T10:00:00Z",
         "note": "Soy Luz Ficticia y me pidieron $50 para «reservar» el turno."},
        {"id": uid(303), "offerId": uid(103), "reason": "ASKS_FOR_MONEY", "status": "PENDING", "countsForPause": True, "_reporter": "r3", "createdAt": "2026-12-13T09:00:00Z", "note": None},
        {"id": uid(304), "offerId": uid(103), "reason": "FAKE_ORGANIZATION", "status": "PENDING", "countsForPause": False, "_reporter": "r4", "createdAt": "2026-12-13T08:00:00Z",
         "note": "No encuentro la agencia en ningún registro. Mi licencia es 7712345."},
        {"id": uid(305), "offerId": uid(112), "reason": "PAY_MISLEADING", "status": "PENDING", "countsForPause": True, "_reporter": "r5", "createdAt": "2026-12-12T08:00:00Z",
         "note": "La paga real era menor que la publicada."},
        {"id": uid(306), "offerId": uid(109), "reason": "INAPPROPRIATE", "status": "UPHELD", "countsForPause": True, "_reporter": "r6", "createdAt": "2026-12-01T08:00:00Z", "note": None},
        {"id": uid(307), "offerId": uid(101), "reason": "OTHER", "status": "DISMISSED", "countsForPause": True, "_reporter": "r7", "createdAt": "2026-12-02T08:00:00Z", "note": "Me equivoqué de oferta."},
    ]
    identity = {
        ORG_A: [{"id": uid(401), "evidence": [{"type": "MERCHANT_REGISTRY", "issuer": "Departamento de Hacienda", "refLast4": "4821", "expiresOn": None},
                                             {"type": "REPRESENTATIVE_ID", "issuer": "DTOP", "refLast4": "77", "expiresOn": "2029-06-30"}],
                 "expiresOn": "2028-12-31", "verifiedAt": "2026-11-02T14:00:00Z", "verifiedByEmail": "central.ficticia@example.invalid",
                 "revokedAt": None, "revokedByEmail": None, "revokeReason": None}],
        ORG_B: [{"id": uid(402), "evidence": [{"type": "MERCHANT_REGISTRY", "issuer": "Departamento de Hacienda", "refLast4": None, "expiresOn": None},
                                             {"type": "REPRESENTATIVE_ID", "issuer": "Pasaporte", "refLast4": "9A", "expiresOn": None}],
                 "expiresOn": "2027-01-05", "verifiedAt": "2026-01-05T14:00:00Z", "verifiedByEmail": "central.ficticia@example.invalid",
                 "revokedAt": None, "revokedByEmail": None, "revokeReason": None}],
        ORG_C: [{"id": uid(403), "evidence": [{"type": "MERCHANT_REGISTRY", "issuer": "Departamento de Hacienda", "refLast4": "1100", "expiresOn": None},
                                             {"type": "REPRESENTATIVE_ID", "issuer": "DTOP", "refLast4": None, "expiresOn": None}],
                 "expiresOn": "2027-06-30", "verifiedAt": "2026-06-30T14:00:00Z", "verifiedByEmail": "central.ficticia@example.invalid",
                 "revokedAt": "2026-12-10T15:00:00Z", "revokedByEmail": "central.ficticia@example.invalid", "revokeReason": "Registro de Comerciante cancelado (dato ficticio)."}],
        ORG_K: [],
    }
    return offers, reports, identity


def notifs():
    return {"items": [
        {"id": "n1", "type": "NETWORK_REPORT_PENDING", "summary": "Notificación", "relatedEntityType": "network_offer", "relatedEntityId": uid(103),
         "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T10:00:00Z", "readAt": None},
        {"id": "n2", "type": "PLATFORM_AGENCY_NO_ACTIVE_ADMIN", "summary": "Una agencia no tiene administración activa", "relatedEntityType": "organization",
         "relatedEntityId": ORG_K, "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-13T10:00:00Z", "readAt": "2026-12-13T11:00:00Z"},
    ], "nextCursor": None}


# N5A: con N5A_AUDIT=1 el backend ficticio imita 212/213 (auditV2, fase 2: motivo obligatorio). Sin él, el contrato
# estricto de 198 (lo que ve N4): rechaza `reason` en moderación y límites y parámetros desconocidos.
DEFAULT_AUDIT = os.environ.get("N5A_AUDIT") == "1" or os.environ.get("N5B_PAGED") == "1"
# N5B: con N5B_PAGED=1 imita además 214: categorías de motivo, listas paginadas, identidades por vencer y auditoría con asOf.
DEFAULT_N5B = os.environ.get("N5B_PAGED") == "1"
REASON_LABELS = {
    "PAGO_ENGANOSO": "Pago o condiciones engañosas", "CONTENIDO_INAPROPIADO": "Contenido inapropiado o discriminatorio",
    "DATOS_CONTACTO": "Datos de contacto fuera de la plataforma", "INFORMACION_FALSA": "Información falsa o incompleta",
    "IDENTIDAD_EN_REVISION": "Identidad de la organización en revisión", "A_PETICION_ORGANIZACION": "A petición de la organización",
    "REVISION_SIN_PROBLEMAS": "Revisión completada sin problemas", "CORREGIDA_POR_ORGANIZACION": "La organización corrigió la oferta",
    "SIN_EVIDENCIA": "Sin evidencia suficiente tras revisar", "NO_INCUMPLE": "La oferta no incumple las normas",
    "REPORTE_DUPLICADO": "Reporte duplicado de otro ya revisado", "AJUSTE_OPERATIVO": "Ajuste operativo de los límites",
    "PREVENCION_ABUSO": "Prevención de abuso o uso indebido", "OTRO": "Otro motivo",
}
_OFF = ["PAGO_ENGANOSO", "CONTENIDO_INAPROPIADO", "DATOS_CONTACTO", "INFORMACION_FALSA", "IDENTIDAD_EN_REVISION", "A_PETICION_ORGANIZACION", "OTRO"]
REASON_FOR = {"PAUSE": _OFF, "CLOSE": _OFF, "RESUME": ["REVISION_SIN_PROBLEMAS", "CORREGIDA_POR_ORGANIZACION", "A_PETICION_ORGANIZACION", "OTRO"],
              "UPHELD": ["PAGO_ENGANOSO", "CONTENIDO_INAPROPIADO", "DATOS_CONTACTO", "INFORMACION_FALSA", "OTRO"],
              "DISMISSED": ["SIN_EVIDENCIA", "NO_INCUMPLE", "REPORTE_DUPLICADO", "OTRO"], "SET": ["AJUSTE_OPERATIVO", "PREVENCION_ABUSO", "OTRO"]}
# Nombres de cuidadoras registradas (ficticios): en un motivo se rechazan (PERSON) diciendo la palabra.
WORKER_NAMES = ["Zuleika"]
ALLOWED_CAPS = {"etnara", "central", "network", "care", "ponce", "diciembre", "enero", "pr"}
ADMIN_EMAIL = "central.ficticia@example.invalid"


def contact_problem(t):
    t = (t or "").lower()
    if re.search(r"[\w.%+-]+@[\w.-]+\.[a-z]{2,}", t): return "EMAIL"
    if re.search(r"(^|[^\w])@[\w_.]{2,}", t): return "HANDLE"
    if re.search(r"(https?://|www\.)", t): return "LINK"
    if len(re.sub(r"[^0-9]", "", t)) >= 7: return "PHONE"
    return None


class Backend:
    def __init__(self, scenario=None):
        self.s = dict(scenario or {})
        self.n5b = self.s.get("n5b", DEFAULT_N5B)
        self.audit_v2 = self.s.get("auditV2", DEFAULT_AUDIT) or self.n5b
        self.audit_pages = 0
        self.decisions = []   # registro de decisiones (212)
        self.seq = 0
        self._reason = None
        self.offers, self.reports, self.identity = seed()
        self.settings = {"maxActiveOffersPerOrg": 30, "maxActiveApplicationsPerCaregiver": 20, "reportPauseThreshold": 2, "updatedAt": "2026-12-01T13:00:00Z"}
        if self.s.get("truncated"):
            self.offers += [offer(1000 + i, ORG_A, "PUBLISHED", title=f"Oferta ficticia en serie {i}", publishedAt="2026-11-01T12:00:00Z") for i in range(205)]
        self.log = []
        self.next = 900
        # Fuentes de la auditoría que no son decisiones (ficticias): eventos de organizaciones y del sistema, identidad y productos.
        self.base_audit = [
            {"occurredAt": "2026-12-12T16:00:00.000000Z", "src": 3, "key": "00000000000000000101", "source": "EVENT", "kind": "OFFER_PUBLISHED", "action": None, "result": None,
             "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": uid(101), "offerTitle": "Cuidado nocturno en Ponce", "actorEmail": "admin.agencia@example.invalid"},
            {"occurredAt": "2026-12-13T04:00:00.000000Z", "src": 3, "key": "00000000000000000102", "source": "EVENT", "kind": "OFFER_PAUSED_REPORTS", "action": None, "result": None,
             "dayOnly": True, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": uid(103), "offerTitle": "Acompañante en Caguas", "actorEmail": None},
            {"occurredAt": "2026-11-02T14:00:00.000000Z", "src": 2, "key": uid(401) + ":V", "source": "IDENTITY", "kind": "IDENTITY_VERIFIED", "action": None, "result": None,
             "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": None, "offerTitle": None, "actorEmail": ADMIN_EMAIL},
            {"occurredAt": "2026-11-01T13:00:00.000000Z", "src": 1, "key": uid(701), "source": "PRODUCT", "kind": "PRODUCT_NETWORK", "action": "ENABLED", "result": None,
             "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": None, "offerTitle": None, "actorEmail": ADMIN_EMAIL,
             "reason": "Alta en Network para el piloto (dato ficticio)."},
            {"occurredAt": "2026-10-20T15:00:00.000000Z", "src": 3, "key": "00000000000000000090", "source": "EVENT", "kind": "CENTRAL_CLOSE", "action": None, "result": None,
             "dayOnly": False, "organizationId": ORG_B, "organizationName": NAME[ORG_B], "offerId": uid(109), "offerTitle": "Cerrada antes por ETNARA", "actorEmail": ADMIN_EMAIL},
        ]
        if self.s.get("n5c"):
            # N5C (215, ficticio): decisiones de organizaciones (liberar con categoría y nota interna; pausa voluntaria).
            self.base_audit += [
                {"occurredAt": "2026-12-14T15:00:00.000000Z", "src": 5, "key": "o00000000000000000001", "source": "ORGANIZATION", "kind": "ORG_RELEASE", "action": "RELEASE",
                 "result": "CLOSED", "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": uid(101), "offerTitle": "Cuidado nocturno en Ponce",
                 "actorEmail": "admin.agencia@example.invalid", "reason": "La organización cubrió el turno de otra forma. Se cubrió con personal propio de la agencia (dato ficticio)."},
                {"occurredAt": "2026-12-14T14:00:00.000000Z", "src": 5, "key": "o00000000000000000002", "source": "ORGANIZATION", "kind": "ORG_PAUSE", "action": "PAUSE",
                 "result": "PAUSED", "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": uid(101), "offerTitle": "Cuidado nocturno en Ponce",
                 "actorEmail": "admin.agencia@example.invalid", "reason": "Revisión interna de la oferta"},
                {"occurredAt": "2026-12-14T13:00:00.000000Z", "src": 5, "key": "o00000000000000000003", "source": "ORGANIZATION", "kind": "ORG_RESUME", "action": "RESUME",
                 "result": "PAUSED_REPORTS", "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A], "offerId": uid(101), "offerTitle": "Cuidado nocturno en Ponce",
                 "actorEmail": "admin.agencia@example.invalid", "reason": None},
            ]
        if self.s.get("manyAudit"):
            for i in range(130):
                self.base_audit.append({"occurredAt": f"2026-09-{1 + i % 28:02d}T{10 + i % 10:02d}:00:00.000000Z", "src": 3, "key": f"{1000 + i:020d}", "source": "EVENT",
                                        "kind": "OFFER_PUBLISHED", "action": None, "result": None, "dayOnly": False, "organizationId": ORG_B, "organizationName": NAME[ORG_B],
                                        "offerId": uid(104), "offerTitle": "Relevo de fin de semana en Guaynabo", "actorEmail": "admin.hogar@example.invalid"})
        if self.s.get("manyReports"):
            # N5B: 120 reportes pendientes intercalados en 4 ofertas (la página 2 trae reportes de ofertas ya cargadas).
            for i in range(120):
                self.reports.append({"id": uid(5000 + i), "offerId": uid(100 + (1, 2, 3, 4)[i % 4]), "reason": "OTHER", "status": "PENDING", "countsForPause": True,
                                     "_reporter": f"m{i}", "createdAt": f"2026-12-{1 + i % 13:02d}T{10 + i % 9:02d}:{i % 60:02d}:00Z", "note": None})
        if self.s.get("oldOffer"):
            # A10: una oferta antigua fuera de las 200 más recientes (con un reporte nuevo).
            self.offers.append(offer(13, ORG_A, "PUBLISHED", title="Oferta antigua para moderar", publishedAt="2026-06-01T12:00:00Z"))
            self.reports.append({"id": uid(308), "offerId": uid(113), "reason": "INAPPROPRIATE", "status": "PENDING", "countsForPause": True, "_reporter": "r8",
                                 "createdAt": "2026-12-14T20:00:00Z", "note": None})

    # ---------------------------------------------------------------- reglas (198)
    def _pending(self, oid):
        return [r for r in self.reports if r["offerId"] == oid and r["status"] == "PENDING"]

    def _identity_ok(self, org):
        return any(self._current(v) for v in self.identity.get(org, []))

    @staticmethod
    def _current(v):
        return v["revokedAt"] is None and (v["expiresOn"] is None or date.fromisoformat(v["expiresOn"]) >= TODAY_PR)

    def _org_ok(self, org):
        return self._identity_ok(org) and PRODUCTS[org][1] and not self.s.get("orgSuspended")

    @staticmethod
    def _vigente(o):
        return ts(o["expiresAt"]) > NOW and ts(o["startsAt"]) > NOW

    def _close(self, o):
        o.update({"status": "CLOSED", "_closedReason": "CENTRAL", "pausedReason": None})

    def _expire(self, o):
        o.update({"status": "EXPIRED", "pausedReason": None})

    def _view(self, o):
        v = {k: val for k, val in o.items() if not k.startswith("_")}
        v["pendingReports"] = len(self._pending(o["id"]))
        if self.audit_v2:  # A9
            v["closedReason"] = o["_closedReason"] if o["status"] == "CLOSED" else None
            v["acceptedApplications"] = o["_accepted"]
        return v

    def _decide(self, kind, action, reason, o=None, report=None, result=None, batch_of=None, before=None, after=None):
        self.seq += 1
        self.decisions.append({"occurredAt": f"2026-12-14T23:{self.seq // 60:02d}:{self.seq % 60:02d}.{self.seq:06d}Z", "src": 4, "key": f"{self.seq:020d}", "source": "DECISION",
                               "kind": kind, "action": action, "result": result, "dayOnly": False, "organizationId": o["organizationId"] if o else None,
                               "organizationName": o["organizationName"] if o else None, "offerId": o["id"] if o else None, "offerTitle": o["title"] if o else None,
                               "reportId": report, "batchOfReportId": batch_of, "actorEmail": ADMIN_EMAIL, "reason": reason, "reasonMissing": reason is None,
                               "beforeValues": before, "afterValues": after})

    def audit_items(self):
        rows = []
        for r in self.base_audit + self.decisions:
            x = {"reportId": None, "batchOfReportId": None, "reason": None, "reasonMissing": False, "beforeValues": None, "afterValues": None}
            x.update(r)
            rows.append(x)
        rows.sort(key=lambda x: (x["occurredAt"], x["src"], x["key"]), reverse=True)
        return rows

    def _report_time(self, iso):
        """N5P (216, ficticio): con {"n5p": True} Central recibe solo la fecha de Puerto Rico (mediodía, 16:00 UTC)."""
        if not self.s.get("n5p"):
            return iso
        from datetime import datetime, timedelta
        day = (datetime.fromisoformat(iso.replace("Z", "+00:00")) - timedelta(hours=4)).date().isoformat()
        return f"{day}T16:00:00.000000Z"

    def _report_view(self, r):
        o = next(x for x in self.offers if x["id"] == r["offerId"])
        extra = {"reviewedAt": r.get("_reviewedAt"), "reviewerEmail": ADMIN_EMAIL if r.get("_reviewedAt") else None, "reviewReason": r.get("_reviewReason"),
                 "reviewBatchOf": r.get("_batchOf")} if self.audit_v2 else {}
        return {**extra, "id": r["id"], "offerId": r["offerId"], "organizationName": o["organizationName"], "offerTitle": o["title"], "offerStatus": o["status"],
                "reason": r["reason"], "note": r["note"], "status": r["status"], "createdAt": self._report_time(r["createdAt"]), "pendingForOffer": len(self._pending(o["id"])),
                "countsForPause": r["countsForPause"]}

    def reason_of(self, body, decision):
        """Motivo de una decisión: texto (212) o, con N5B, categoría + nota. Devuelve (texto, None) o (None, (código, estado, extra))."""
        if self.n5b and "reasonCode" in body:
            if "reason" in body:
                return None, ("REASON_REQUIRED", 400, {})
            code, note = body["reasonCode"], (body.get("reasonNote") or "").strip()
            if code not in REASON_FOR[decision]:
                return None, ("NETWORK_REASON_CODE_INVALID", 400, {})
            if len(note) > 200 or (code == "OTRO" and len(note) < 10):
                return None, ("REASON_REQUIRED", 400, {})
            text = REASON_LABELS[code] + (f". {note}" if note else "")
        else:
            text = body.get("reason")
            if not isinstance(text, str) or not 10 <= len(text.strip()) <= 300:
                return None, ("REASON_REQUIRED", 400, {})
            text = text.strip()
        if contact_problem(text):
            return None, ("NETWORK_REASON_NOT_ALLOWED", 422, {"category": contact_problem(text)})
        if self.n5b:
            # 214: regla fija (sin consultar el registro): palabra con mayúscula a media frase que no está en la lista.
            toks = list(re.finditer(r"([^\W\d_]+)", text))
            for i, m in enumerate(toks):
                w, before = m.group(1), text[:m.start()]
                if i > 0 and len(w) >= 3 and w[0].isupper() and not re.search(r"[.!?¡¿:;]\s*$", before) and w.lower() not in ALLOWED_CAPS:
                    return None, ("NETWORK_REASON_NOT_ALLOWED", 422, {"category": "NAME", "word": w})
        else:
            for w in WORKER_NAMES:
                if re.search(rf"\b{w}\b", text):
                    return None, ("NETWORK_REASON_NOT_ALLOWED", 422, {"category": "PERSON"})
        return text, None

    def offer_action(self, oid, action, reason):
        if not isinstance(reason, str) or not 10 <= len(reason.strip()) <= 300:
            return "INVALID_PAYLOAD", 400
        o = next((x for x in self.offers if x["id"] == oid), None)
        if not o:
            return "NETWORK_OFFER_NOT_FOUND", 404
        s, r = o["status"], o["pausedReason"]
        if action == "PAUSE" and (s == "PUBLISHED" or (s == "PAUSED" and r in ("IDENTITY", "NETWORK_OFF", "SUSPENDED")) or (s == "EXPIRED" and o["_accepted"] > 0)):
            o.update({"status": "PAUSED", "pausedReason": "CENTRAL"})
        elif action == "RESUME" and s == "PAUSED" and r in ("CENTRAL", "REPORTS") and ts(o["expiresAt"]) > NOW and self._org_ok(o["organizationId"]):
            o.update({"status": "PUBLISHED", "pausedReason": None})
        elif action == "RESUME" and s == "PAUSED" and r in ("CENTRAL", "REPORTS") and not self._vigente(o):
            self._expire(o)
        elif action == "CLOSE" and (s in ("DRAFT", "PUBLISHED", "PAUSED", "FILLED", "EXPIRED") or (s == "CLOSED" and o["_closedReason"] == "ORGANIZATION")):
            self._close(o)
        else:
            return "NETWORK_ACTION_INVALID", 400
        if self.audit_v2:
            self._decide("OFFER_ACTION", action, reason.strip(), o, result=o["status"])
        return None, 200

    def review(self, rid, decision):
        rep = next((x for x in self.reports if x["id"] == rid), None)
        if not rep:
            return "NETWORK_REPORT_NOT_FOUND", 404
        if rep["status"] != "PENDING":
            return "NETWORK_REPORT_ALREADY_REVIEWED", 409
        o = next(x for x in self.offers if x["id"] == rep["offerId"])
        if decision == "UPHELD":
            batch = [x for x in self._pending(o["id"]) if x["id"] != rid]
            for x in self._pending(o["id"]):
                x["status"] = "UPHELD"
                x["_reviewedAt"] = "2026-12-14T23:00:00Z"
                x["_reviewReason"] = self._reason
                x["_batchOf"] = rid if x["id"] != rid else None
            if o["status"] in ("DRAFT", "PUBLISHED", "PAUSED", "FILLED", "EXPIRED") or (o["status"] == "CLOSED" and o["_closedReason"] == "ORGANIZATION"):
                self._close(o)
            if self.audit_v2:
                self._decide("REPORT_REVIEW", "UPHELD", self._reason, o, rid, o["status"])
                for x in batch:
                    self._decide("REPORT_REVIEW", "UPHELD", self._reason, o, x["id"], o["status"], batch_of=rid)
        else:
            rep["status"] = "DISMISSED"
            rep["_reviewedAt"] = "2026-12-14T23:00:00Z"
            rep["_reviewReason"] = self._reason
            counting = {x["_reporter"] for x in self._pending(o["id"]) if x["countsForPause"]}
            if o["status"] == "PAUSED" and o["pausedReason"] == "REPORTS" and len(counting) < self.settings["reportPauseThreshold"]:
                if self._vigente(o) and self._org_ok(o["organizationId"]):
                    o.update({"status": "PUBLISHED", "pausedReason": None})
                elif not self._vigente(o):
                    self._expire(o)
            if self.audit_v2:
                self._decide("REPORT_REVIEW", "DISMISSED", self._reason, o, rid, o["status"])
        return None, 200

    def verify(self, org, body):
        if not isinstance(body, dict) or set(body) - {"evidence", "expiresOn"}:
            return "INVALID_PAYLOAD", 400
        ev = body.get("evidence")
        if not isinstance(ev, list) or not 1 <= len(ev) <= 6:
            return "INVALID_PAYLOAD", 400
        for e in ev:
            if set(e) - {"type", "issuer", "refLast4", "expiresOn"} or e.get("type") not in ("MERCHANT_REGISTRY", "LEGAL_ENTITY_REGISTRY", "LICENSE", "REPRESENTATIVE_ID") \
                    or not 2 <= len((e.get("issuer") or "").strip()) <= 120 or not re.fullmatch(r"[A-Za-z0-9]{0,4}", e.get("refLast4") or ""):
                return "INVALID_PAYLOAD", 400
        if [o for o in ORGS if o["id"] == org][0]["organization_type"] == "INDEPENDENT_PROVIDER":
            return "PRODUCT_NOT_AVAILABLE_FOR_MODALITY", 409
        types = {e["type"] for e in ev}
        if "MERCHANT_REGISTRY" not in types or "REPRESENTATIVE_ID" not in types:
            return "NETWORK_IDENTITY_EVIDENCE_INVALID", 400
        dates = [date.fromisoformat(d) for d in [body.get("expiresOn")] + [e.get("expiresOn") for e in ev] if d]
        exp = min(dates) if dates else None
        if exp is None or exp > TODAY_PR + timedelta(days=1826):
            return "NETWORK_IDENTITY_EXPIRY_REQUIRED", 400
        if exp < TODAY_PR:
            return "NETWORK_IDENTITY_EXPIRED", 409
        for v in self.identity.setdefault(org, []):
            if v["revokedAt"] is None:
                v.update({"revokedAt": "2026-12-14T23:00:00Z", "revokedByEmail": "central.ficticia@example.invalid", "revokeReason": "Reemplazada por una verificación nueva"})
        self.next += 1
        self.identity[org].insert(0, {"id": uid(self.next), "evidence": [{"type": e["type"], "issuer": e["issuer"].strip(), "refLast4": e.get("refLast4") or None,
                                      "expiresOn": e.get("expiresOn") or None} for e in ev], "expiresOn": exp.isoformat(), "verifiedAt": "2026-12-14T23:00:00Z",
                                      "verifiedByEmail": "central.ficticia@example.invalid", "revokedAt": None, "revokedByEmail": None, "revokeReason": None})
        return None, 201

    def revoke(self, org, body):
        reason = (body or {}).get("reason")
        if not isinstance(reason, str) or not 10 <= len(reason.strip()) <= 300:
            return "INVALID_PAYLOAD", 400, None
        live = [v for v in self.identity.get(org, []) if v["revokedAt"] is None]
        if not live:
            return "NETWORK_IDENTITY_NOT_FOUND", 404, None
        for v in live:
            v.update({"revokedAt": "2026-12-14T23:00:00Z", "revokedByEmail": "central.ficticia@example.invalid", "revokeReason": reason.strip()})
        n = 0
        for o in self.offers:
            if o["organizationId"] == org and o["status"] == "PUBLISHED":
                o.update({"status": "PAUSED", "pausedReason": "IDENTITY"})
                n += 1
        return None, 200, n

    # ---------------------------------------------------------------- router
    def me(self):
        return {"user": {"id": uid(9), "email": "central.ficticia@example.invalid", "phone": None}, "platformAdmin": not self.s.get("notPlatform"),
                "organizations": [{"id": ORG_A, "name": NAME[ORG_A], "type": "AGENCY", "membershipStatus": "ACTIVE", "roles": ["ORGANIZATION_ADMIN"],
                                   "features": [], "products": ["CARE", "NETWORK"]}] if self.s.get("notPlatform") else []}

    def handle(self, route):
        req = route.request
        url = req.url.replace(API, "")
        path, _, query = url.partition("?")
        qs = dict(p.split("=", 1) for p in query.split("&") if "=" in p)
        method = req.method
        body = None
        if req.post_data:
            try:
                body = json.loads(req.post_data)
            except ValueError:
                body = req.post_data
        if method != "OPTIONS":
            self.log.append({"method": method, "path": path, "query": qs, "body": body})

        def ok(data, status=200):
            route.fulfill(status=status, content_type="application/json", headers=CORS, body=json.dumps(data))

        def err(code, status):
            route.fulfill(status=status, content_type="application/json", headers=CORS, body=json.dumps({"error": code}))

        if method == "OPTIONS":
            return route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"})
        if path == "/me":
            return ok(self.me())
        if path == "/me/notifications":
            return ok(self.s.get("notifs", notifs()))
        if path.startswith("/me/notifications/"):
            return ok({})
        is_network = path.startswith("/platform/network") or "/network-identity" in path
        if (is_network or path.endswith("/products")) and self.s.get("notPlatform"):
            return err("PLATFORM_ADMIN_REQUIRED", 403)
        if is_network and self.s.get("n1Missing"):
            return err("NOT_FOUND", 404)
        if is_network and self.s.get("offline"):
            return route.abort("internetdisconnected")
        if path == "/platform/organizations" and method == "GET":
            return ok({"organizations": ORGS})
        if path == "/platform/organization-types":
            return ok({"types": [{"code": "HOME_CARE_AGENCY", "available": True}, {"code": "RESIDENTIAL_CARE_HOME", "available": True}, {"code": "INDEPENDENT_PROVIDER", "available": False}]})
        if path == "/platform/modalities":
            return ok({"modalities": []})
        m = re.match(r"^/platform/organizations/([^/]+)/(overview|features|products|billing-admins|admin-invitations|network-identity(?:/revoke)?)$", path)
        if m:
            org, what = m.group(1), m.group(2)
            o = next((x for x in ORGS if x["id"] == org), None)
            if not o:
                return err("ORGANIZATION_NOT_FOUND", 404)
            if what == "overview":
                return ok({"organization": o, "locations": [{"id": uid(60), "name": "Sede ficticia principal"}], "counts": {"active_workers": 12, "residents": 30}})
            if what == "features":
                return ok({"features": [], "history": []})
            if what == "billing-admins":
                return ok({"billingEnabled": False, "admins": []})
            if what == "admin-invitations":
                return ok({"invitations": []})
            if what == "products":
                if method != "GET":
                    return err("NOT_EXPECTED_IN_N4", 405)
                care, network = PRODUCTS[org]
                hist = [{"product": "NETWORK", "enabled": True, "reason": "Alta en Network para el piloto (dato ficticio).", "occurredAt": "2026-11-01T13:00:00Z",
                         "actorEmail": "central.ficticia@example.invalid"}] if network else []
                return ok({"care": care, "network": network, "networkAvailable": o["organization_type"] != "INDEPENDENT_PROVIDER",
                           "carePendingOperations": {"shifts": 0} if care else None, "history": hist})
            if what == "network-identity" and method == "GET":
                if o["organization_type"] == "INDEPENDENT_PROVIDER":
                    return ok({"items": []})
                items = [dict(v, current=self._current(v)) for v in self.identity.get(org, [])]
                return ok({"items": items[:20]})
            if what == "network-identity" and method == "POST":
                code, status = self.verify(org, body)
                return err(code, status) if code else ok({"id": self.identity[org][0]["id"]}, 201)
            if what == "network-identity/revoke":
                code, status, n = self.revoke(org, body)
                return err(code, status) if code else ok({"offersPaused": n})
        caps = {"auditV2": True, "offerById": True, "reasonRequired": True} if self.audit_v2 else None
        if caps and self.n5b:
            caps.update({"reasonCodes": True, "pagedLists": True, "identityExpiring": True, "auditAsOf": True})
        if caps and self.n5b and self.s.get("n5c"):
            caps["orgDecisions"] = True  # N5C (215): fuente ORGANIZATION en la auditoría

        def reject(e):
            return route.fulfill(status=e[1], content_type="application/json", headers=CORS, body=json.dumps({"error": e[0], **e[2]}))

        def page_of(rows, ts_key):
            limit = int(qs.get("limit", "50"))
            if not 1 <= limit <= 100:
                return None
            if qs.get("cursor"):
                try:
                    c = json.loads(base64.urlsafe_b64decode(qs["cursor"] + "=" * (-len(qs["cursor"]) % 4)))
                except ValueError:
                    return None
                rows = [r for r in rows if (r[ts_key], r["id"]) < (c["ts"], c["id"])]
            pg, nxt = rows[:limit], None
            if len(rows) > limit:
                nxt = base64.urlsafe_b64encode(json.dumps({"ts": pg[-1][ts_key], "id": pg[-1]["id"]}).encode()).decode().rstrip("=")
            return pg, nxt
        if path == "/platform/network/settings" and method == "GET" and self.s.get("settings500", 0) > 0:
            self.s["settings500"] -= 1
            return err("INTERNAL_ERROR", 500)
        if path == "/platform/network/settings":
            if method == "PUT":
                keys = {"maxActiveOffersPerOrg": (1, 500), "maxActiveApplicationsPerCaregiver": (1, 200), "reportPauseThreshold": (1, 20)}
                extra = ({"reason", "expectedUpdatedAt"} | ({"reasonCode", "reasonNote"} if self.n5b else set())) if self.audit_v2 else set()
                if not isinstance(body, dict) or not set(keys) <= set(body) or set(body) - set(keys) - extra \
                        or any(not isinstance(body[k], int) or not lo <= body[k] <= hi for k, (lo, hi) in keys.items()):
                    return err("INVALID_PAYLOAD", 400)
                if self.audit_v2:
                    reason, e = self.reason_of(body, "SET")
                    if e:
                        return reject(e)
                    if body.get("expectedUpdatedAt") and body["expectedUpdatedAt"][:23] != self.settings["updatedAt"][:23]:
                        return err("NETWORK_SETTINGS_CHANGED", 409)
                    before = {k: self.settings[k] for k in keys}
                    self.settings.update({k: body[k] for k in keys})
                    self.seq += 1
                    self.settings["updatedAt"] = f"2026-12-14T23:30:{self.seq % 60:02d}.000Z"
                    self._decide("SETTINGS_CHANGE", "SET", reason, before=before, after={k: self.settings[k] for k in keys})
                else:
                    self.settings.update(body)
                    self.settings["updatedAt"] = "2026-12-14T23:00:00Z"
            return ok({"settings": self.settings, **({"capabilities": caps} if caps else {})})
        if path == "/platform/network/offers" and method == "GET":
            if set(qs) - ({"organizationId", "status"} | ({"cursor", "limit"} if self.n5b else set())):
                return err("INVALID_PAYLOAD", 400)
            rows = [o for o in self.offers if (not qs.get("organizationId") or o["organizationId"] == qs["organizationId"]) and (not qs.get("status") or o["status"] == qs["status"])]
            rows.sort(key=lambda o: (o["publishedAt"] or "", o["id"]), reverse=True)
            if self.n5b and ("limit" in qs or "cursor" in qs):
                r = page_of(rows, "publishedAt")
                if r is None:
                    return err("INVALID_PAYLOAD", 400)
                return ok({"items": [self._view(o) for o in r[0]], "nextCursor": r[1]})
            return ok({"items": [self._view(o) for o in rows[:200]]})
        m = re.match(r"^/platform/network/offers/([0-9a-f-]{36})$", path)
        if m and method == "GET":
            if not self.audit_v2:
                return err("NOT_FOUND", 404)
            o = next((x for x in self.offers if x["id"] == m.group(1) and x["status"] != "DRAFT"), None)
            return ok({"offer": self._view(o)}) if o else err("NETWORK_OFFER_NOT_FOUND", 404)
        m = re.match(r"^/platform/network/offers/([^/]+)/action$", path)
        if m and method == "POST":
            keys_ok = isinstance(body, dict) and (set(body) == {"action", "reason"} or (self.n5b and {"action", "reasonCode"} <= set(body) <= {"action", "reasonCode", "reasonNote"}))
            if not keys_ok or body["action"] not in ("PAUSE", "RESUME", "CLOSE"):
                return err("INVALID_PAYLOAD", 400)
            reason = body.get("reason")
            if self.audit_v2:
                reason, e = self.reason_of(body, body["action"])
                if e:
                    return reject(e)
            code, status = self.offer_action(m.group(1), body["action"], reason)
            if code:
                return err(code, status)
            o = next(x for x in self.offers if x["id"] == m.group(1))
            return ok({"ok": True, **({"status": o["status"]} if self.audit_v2 else {})})
        if path == "/platform/network/flags" and method == "GET":
            if set(qs) - (({"status", "offerId"} | ({"organizationId", "cursor", "limit"} if self.n5b else set())) if self.audit_v2 else {"status"}):
                return err("INVALID_PAYLOAD", 400)
            rows = [r for r in self.reports if (not qs.get("status") or r["status"] == qs["status"]) and (not qs.get("offerId") or r["offerId"] == qs["offerId"])]
            rows.sort(key=lambda r: (r["createdAt"], r["id"]), reverse=True)
            if self.n5b and ("limit" in qs or "cursor" in qs):
                r = page_of(rows, "createdAt")
                if r is None:
                    return err("INVALID_PAYLOAD", 400)
                return ok({"items": [self._report_view(x) for x in r[0]], "nextCursor": r[1]})
            return ok({"items": [self._report_view(r) for r in rows[:200]]})
        m = re.match(r"^/platform/network/flags/([^/]+)/review$", path)
        if m and method == "POST":
            allowed = ({"decision", "reason"} | ({"reasonCode", "reasonNote"} if self.n5b else set())) if self.audit_v2 else {"decision"}
            if not isinstance(body, dict) or "decision" not in body or set(body) - allowed or body["decision"] not in ("UPHELD", "DISMISSED"):
                return err("INVALID_PAYLOAD", 400)
            self._reason = None
            if self.audit_v2:
                reason, e = self.reason_of(body, body["decision"])
                if e:
                    return reject(e)
                self._reason = reason
            code, status = self.review(m.group(1), body["decision"])
            return err(code, status) if code else ok({"ok": True})
        if path == "/platform/network/audit" and method == "GET":
            if not self.audit_v2:
                return err("NOT_FOUND", 404)
            if path == "/platform/network/audit" and self.n5b and self.s.get("lateRow") and qs.get("cursor") and not self.s.get("_lateDone"):
                # Transacción larga (ficticia): una decisión con hora anterior a lo ya visto se confirma tras la primera página.
                self.s["_lateDone"] = True
                self.base_audit.append({"occurredAt": "2026-12-14T22:59:59.000001Z", "src": 3, "key": "00000000000000000999", "source": "EVENT", "kind": "OFFER_EXPIRED",
                                        "action": None, "result": None, "dayOnly": False, "organizationId": ORG_A, "organizationName": NAME[ORG_A],
                                        "offerId": uid(102), "offerTitle": "Acompañante de tarde en Juana Díaz", "actorEmail": None})
            if self.n5b and self.s.get("auditExpired") and qs.get("cursor") and not self.s.get("_expiredDone"):
                self.s["_expiredDone"] = True
                return err("NETWORK_AUDIT_CURSOR_EXPIRED", 409)
            if set(qs) - {"organizationId", "offerId", "sources", "from", "to", "cursor", "limit"}:
                return err("INVALID_PAYLOAD", 400)
            limit = int(qs.get("limit", "50"))
            if not 1 <= limit <= 100:
                return err("INVALID_PAYLOAD", 400)
            srcs = set(qs["sources"].split("%2C") if "sources" in qs else []) | (set(qs["sources"].split(",")) if "sources" in qs else set())
            items = [x for x in self.audit_items()
                     if (not qs.get("organizationId") or x["organizationId"] == qs["organizationId"]) and (not qs.get("offerId") or x["offerId"] == qs["offerId"])
                     and (not srcs or x["source"] in srcs)
                     and (not qs.get("from") or x["occurredAt"] >= qs["from"].replace("%3A", ":")[:19]) and (not qs.get("to") or x["occurredAt"] < qs["to"].replace("%3A", ":")[:19])]
            if qs.get("cursor"):
                try:
                    c = json.loads(base64.urlsafe_b64decode(qs["cursor"] + "=" * (-len(qs["cursor"]) % 4)))
                except ValueError:
                    return err("INVALID_PAYLOAD", 400)
            all_items = list(items)
            if qs.get("cursor"):
                items = [x for x in items if (x["occurredAt"], x["src"], x["key"]) < (c["ts"], c["src"], c["key"])]
            page = items[:limit]
            nxt = None
            as_of = (c.get("asOf") if qs.get("cursor") else None) or "2026-12-14T23:59:59.000000Z"
            if len(items) > limit:
                last = page[-1]
                nxt = base64.urlsafe_b64encode(json.dumps({"ts": last["occurredAt"], "src": last["src"], "key": last["key"], **({"asOf": as_of} if self.n5b else {})}).encode()).decode().rstrip("=")
            if self.n5b:
                last = page[-1] if page else None
                count = len([x for x in all_items if (x["occurredAt"], x["src"], x["key"]) >= (last["occurredAt"], last["src"], last["key"])]) if last else None
                return ok({"items": page, "nextCursor": nxt, "asOf": as_of, "countThroughLast": count})
            return ok({"items": page, "nextCursor": nxt})
        if path == "/platform/network/identity-expiring" and method == "GET":
            if not self.n5b:
                return err("NOT_FOUND", 404)
            days = int(qs.get("days", "30"))
            items = [
                {"organizationId": ORG_C, "organizationName": NAME[ORG_C], "verificationId": uid(403), "expiresOn": "2026-12-10", "daysLeft": -4, "alerts": ["D30", "D7", "EXPIRED"], "orgAlerts": ["D30", "D7"], "offersPausedIdentity": 1},
                {"organizationId": ORG_B, "organizationName": NAME[ORG_B], "verificationId": uid(402), "expiresOn": "2026-12-19", "daysLeft": 5, "alerts": ["D30", "D7"], "orgAlerts": ["D30", "D7"], "offersPausedIdentity": 0},
                {"organizationId": ORG_A, "organizationName": NAME[ORG_A], "verificationId": uid(401), "expiresOn": "2027-01-08", "daysLeft": 25, "alerts": ["D30"], "offersPausedIdentity": 0},
                {"organizationId": ORG_K, "organizationName": NAME[ORG_K], "verificationId": uid(404), "expiresOn": "2027-02-02", "daysLeft": 50, "alerts": [], "offersPausedIdentity": 0},
            ]
            return ok({"items": [x for x in items if x["daysLeft"] <= days]})
        if method == "GET":
            return ok({"items": []})
        return ok({})


def all_offers_snapshot(be):
    return {o["id"]: (o["status"], o["pausedReason"], o["_closedReason"]) for o in be.offers}


__all__ = ["API", "TOKEN", "NOW", "ORG_A", "ORG_B", "ORG_C", "ORG_I", "ORG_K", "Backend", "uid", "notifs", "copy"]
