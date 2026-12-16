"""
N5C · backend FICTICIO del portal de organizaciones (N5C_FICTICIO). Extiende el de N3 (198) con las reglas de la migración 215:
  · POST /offers/:id/pause {reasonCode, reasonNote?}: solo PUBLISHED; con una selección vigente → NETWORK_OFFER_HAS_SELECTIONS.
  · POST /offers/:id/resume sobre una pausa ORGANIZATION: límite de activas, vigencia, identidad y umbral de reportes (→ PAUSED/REPORTS).
  · POST /applications/:id/release {reasonCode, reasonNote?}: solo ACCEPTED (nunca HIRED); la plaza queda libre y se retiran
    contacto y credenciales derivados. No toca otras solicitudes.
  · GET /offers/:id/decisions: historial (quién, cuándo, categoría y nota interna).
  · 10 pausas o reanudaciones por oferta y hora → NETWORK_RATE_LIMITED (429).
Con el escenario {"legacy": True} se comporta como el backend sin 215 (sin capacidades ni rutas nuevas): compatibilidad.
Todos los datos son inventados. No es el backend: lo autorizado de verdad lo decide 215.
"""
import json
import re
import sys
from pathlib import Path

import importlib.util

_spec = importlib.util.spec_from_file_location("n3_fake_backend", Path(__file__).parent.parent / "n3-capturas" / "fake_backend.py")
n3 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(n3)
NOW, ORG_CN, ORG_NO, TOKEN, appl, iso, offer, text_problem, ts, uid = n3.NOW, n3.ORG_CN, n3.ORG_NO, n3.TOKEN, n3.appl, n3.iso, n3.offer, n3.text_problem, n3.ts, n3.uid

LABELS = {"TURNO_CUBIERTO": "La organización cubrió el turno de otra forma", "SERVICIO_CAMBIO": "El servicio se canceló o cambió",
          "REQUISITOS": "No se cumplen los requisitos del puesto", "COORDINACION": "No fue posible coordinar el turno",
          "REVISION_INTERNA": "Revisión interna de la oferta", "PAUSA_TEMPORAL": "Pausa temporal de la organización", "OTRO_ORG": "Otro motivo de la organización"}  # = 215
ALLOWED = {"RELEASE": {"TURNO_CUBIERTO", "SERVICIO_CAMBIO", "REQUISITOS", "COORDINACION", "OTRO_ORG"},
           "PAUSE": {"REVISION_INTERNA", "SERVICIO_CAMBIO", "PAUSA_TEMPORAL", "OTRO_ORG"}}
ADMIN = "admin.ficticia@example.invalid"
O12, O13 = uid(112), uid(113)


class Backend(n3.Backend):
    def __init__(self, scenario=None):
        super().__init__(scenario)
        # Oferta publicada sin selecciones (se puede pausar) y una ya en pausa voluntaria.
        o12 = offer(12, title="Cuidado de tarde en Ponce", seats=3)
        o13 = offer(13, status="PAUSED", pausedReason="ORGANIZATION", title="Acompañante en Juana Díaz", municipality="Juana Díaz", seats=1)
        self.offers[ORG_CN] += [o12, o13]
        self.apps[o12["id"]] = [appl(14, "SUBMITTED"), appl(15, "ACCEPTED", joinConsent=True, acceptedAt="2026-12-14T18:00:00Z", credentialsIncluded=1),
                                appl(16, "HIRED", hireMode="IN_ETNARA", hiredAt="2026-12-13T12:00:00Z", joinConsent=True)]
        self.apps[o13["id"]] = [appl(17, "ACCEPTED", joinConsent=False, contactShared=True, acceptedAt="2026-12-13T18:00:00Z")]
        self.decisions = {o13["id"]: [{"id": 1, "occurredAt": "2026-12-14T12:00:00Z", "actorEmail": ADMIN, "action": "PAUSE", "result": "PAUSED", "applicationId": None,
                                       "reasonCode": "PAUSA_TEMPORAL", "reasonLabel": LABELS["PAUSA_TEMPORAL"], "reason": "La familia pidió esperar una semana.", "notified": 1}]}
        self.rate = {}
        self.notified = []  # (tipo, solicitud) — para comprobar que no se duplican avisos

    # ------------------------------------------------------------------ reglas 215
    def _reason(self, action, body):
        """Mismos códigos que las rutas y la 215: REASON_REQUIRED (400) y NETWORK_REASON_NOT_ALLOWED (422, category/word)."""
        allowed = {"reasonCode", "reasonNote"} | ({"confirm"} if action == "RELEASE" else set())
        if not isinstance(body, dict) or set(body) - allowed or (action == "RELEASE" and body.get("confirm") is not True):
            return ("INVALID_PAYLOAD", 400)
        code, note = body.get("reasonCode"), (body.get("reasonNote") or "").strip()
        if code not in ALLOWED[action]:
            return ("NETWORK_REASON_CODE_INVALID", 400)
        if code == "OTRO_ORG" and not note:
            return ("REASON_REQUIRED", 400)
        if note and not 10 <= len(note) <= 300:
            return ("REASON_REQUIRED", 400)
        if note and text_problem(note):
            return ("NETWORK_REASON_NOT_ALLOWED", 422, {"category": text_problem(note)})
        # Regla de nombres de N5B: palabra de 3+ letras con mayúscula a media frase (versión reducida).
        for m in re.finditer(r"(?<![.!?¡¿:;\n])\s([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,})", note or ""):
            if m.group(1) not in {"ETNARA"}:
                return ("NETWORK_REASON_NOT_ALLOWED", 422, {"category": "NAME", "word": m.group(1)})
        return None


    def _decide(self, o, action, result, code=None, note=None, app_id=None, notified=0):
        lst = self.decisions.setdefault(o["id"], [])
        self.next += 1
        lst.insert(0, {"id": self.next, "occurredAt": iso(NOW), "actorEmail": ADMIN, "action": action, "result": result, "applicationId": app_id,
                       "reasonCode": code, "reasonLabel": LABELS.get(code), "reason": (note or "").strip() or None, "notified": notified})

    def _notify(self, kind, o):
        n = 0
        for a in self.apps.get(o["id"], []):
            if a["status"] in ("SUBMITTED", "SHORTLISTED", "ACCEPTED") and (kind, a["id"]) not in self.notified:
                self.notified.append((kind, a["id"])); n += 1
        return n

    def _rate(self, o):
        self.rate[o["id"]] = self.rate.get(o["id"], 0) + 1
        return self.rate[o["id"]] > 10

    def network(self, org, rest, method, body, ok, err, route):
        s = self.s

        def fail(problem):
            """Error con sus datos (p. ej. category y word de NETWORK_REASON_NOT_ALLOWED), como las rutas reales."""
            extra = problem[2] if len(problem) > 2 else {}
            return route.fulfill(status=problem[1], content_type="application/json", headers=n3.CORS, body=json.dumps({"error": problem[0], **extra}))
        if s.get("legacy"):
            if rest.endswith(("/pause", "/release", "/decisions")):
                return err("NOT_FOUND", 404)
            return super().network(org, rest, method, body, ok, err, route)
        offers = self.offers.setdefault(org, [])
        caps = {"orgPause": True, "release": True, "decisions": True}
        m = re.match(r"^/offers/([^/]+)(/[a-z]+)?$", rest)
        if m and not s.get("offline"):
            o = next((x for x in offers if x["id"] == m.group(1)), None)
            sub = m.group(2) or ""
            if o and sub == "" and method == "GET":
                self._recount(o)
                return ok({"offer": self._offer_view(o), "capabilities": caps})
            if o and sub == "/decisions" and method == "GET":
                return ok({"items": self.decisions.get(o["id"], [])})
            if o and sub == "/pause" and method == "POST":
                problem = self._reason("PAUSE", body)
                if problem:
                    return fail(problem)
                if o["status"] != "PUBLISHED":
                    return err("NETWORK_OFFER_NOT_PAUSABLE", 409)
                if any(a["status"] == "SELECTED" and ts(a["acceptanceDeadline"]) > NOW for a in self.apps.get(o["id"], [])):
                    return err("NETWORK_OFFER_HAS_SELECTIONS", 409)
                if self._rate(o):
                    return err("NETWORK_RATE_LIMITED", 429)
                o.update({"status": "PAUSED", "pausedReason": "ORGANIZATION"})
                self._decide(o, "PAUSE", "PAUSED", body["reasonCode"], body.get("reasonNote"), notified=self._notify("PAUSED_BY_ORG", o))
                return ok({"status": "PAUSED", "pausedReason": "ORGANIZATION"})
            if o and sub == "/resume" and method == "POST" and o["status"] == "PAUSED" and o["pausedReason"] == "ORGANIZATION":
                if self._rate(o):
                    return err("NETWORK_RATE_LIMITED", 429)
                if s.get("noIdentity"):
                    return err("NETWORK_IDENTITY_REQUIRED", 409)
                if ts(o["expiresAt"]) <= NOW or ts(o["startsAt"]) <= NOW or s.get("orgSuspended"):
                    return err("NETWORK_OFFER_NOT_RESUMABLE", 409)
                if s.get("atLimit"):
                    return err("NETWORK_OFFER_LIMIT", 409)
                if s.get("reportsReached"):
                    o.update({"pausedReason": "REPORTS"})
                    self._decide(o, "RESUME", "PAUSED_REPORTS")
                    return ok({"status": "PAUSED", "pausedReason": "REPORTS"})
                o.update({"status": "PUBLISHED", "pausedReason": None})
                self._decide(o, "RESUME", "PUBLISHED", notified=self._notify("RESUMED_BY_ORG", o))
                return ok({"status": "PUBLISHED"})
        m = re.match(r"^/applications/([^/]+)/release$", rest)
        if m and method == "POST":
            o, a = self._find_app(org, m.group(1))
            if not a:
                return err("NETWORK_APPLICATION_NOT_FOUND", 404)
            problem = self._reason("RELEASE", body)
            if problem:
                return fail(problem)
            if a["status"] != "ACCEPTED":
                return err("NETWORK_APPLICATION_STATE", 409)
            # 198 app_network_end_application(CLOSED): borra los vínculos de credenciales; el contacto deja de leerse; la plaza se libera.
            a.update({"status": "CLOSED", "credentialsIncluded": 0, "contactShared": False})
            self._recount(o)
            self._decide(o, "RELEASE", "CLOSED", body["reasonCode"], body.get("reasonNote"), app_id=a["id"], notified=1)
            return ok({"status": "CLOSED"})
        if rest == "/offers" and method == "GET" and not s.get("offline") and not s.get("soon") and not s.get("disabled"):
            for o in offers:
                self._recount(o)
            return ok({"items": [self._offer_view(o) for o in sorted(offers, key=lambda o: o["createdAt"], reverse=True)], "capabilities": caps})
        return super().network(org, rest, method, body, ok, err, route)
