"""
N3 · backend FICTICIO en el navegador (N3_FICTICIO). Todos los datos son inventados y viven solo aquí, fuera de src/.
Imita las reglas de estado de la migración 198 (commit 84aeac1) para las rutas /organizations/:id/network/* lo
suficiente para probar la interfaz con interacción real: estados de oferta y solicitud, plazas, identidad, cierre,
selección (48 h), contratación (IN_ETNARA / EXTERNAL), NETWORK_HIRE_MODE_CHANGED, contacto y credenciales.
No es el backend: el comportamiento autorizado de verdad lo decide N1. Cada petición queda registrada (método, ruta, cuerpo).
"""
import copy
import json
import re

API = "https://api.capturas.invalid"
TOKEN = "token-ficticio-n3"
CORS = {"access-control-allow-origin": "*", "cache-control": "no-store"}

ORG_CN = "00000000-0000-4000-8000-000000000010"   # Care + Network
ORG_NO = "00000000-0000-4000-8000-000000000020"   # solo Network
ORG_C = "00000000-0000-4000-8000-000000000030"    # solo Care

ORGS = {
    ORG_CN: {"id": ORG_CN, "name": "Agencia Ficticia Cuidar Bien", "type": "AGENCY", "membershipStatus": "ACTIVE", "roles": ["ORGANIZATION_ADMIN"], "features": [], "products": ["CARE", "NETWORK"]},
    ORG_NO: {"id": ORG_NO, "name": "Hogar Ficticio Solo Network", "type": "AGENCY", "membershipStatus": "ACTIVE", "roles": ["ORGANIZATION_ADMIN"], "features": [], "products": ["NETWORK"]},
    ORG_C: {"id": ORG_C, "name": "Agencia Ficticia Solo Care", "type": "AGENCY", "membershipStatus": "ACTIVE", "roles": ["ORGANIZATION_ADMIN"], "features": [], "products": ["CARE"]},
}
OFFER_KEYS = {"title", "description", "role", "careSetting", "municipality", "startsAt", "endsAt", "payType", "payAmountCents", "seats", "requiredCredentialCodes"}


def uid(n):
    return f"00000000-0000-4000-8000-{n:012d}"


def offer(n, **over):
    base = {"id": uid(100 + n), "status": "PUBLISHED", "title": "Cuidado nocturno a señora de 82 años", "description": "Acompañamiento durante la noche y cambios de posición.",
            "role": "Cuidado nocturno", "careSetting": "DOMICILIO", "municipality": "Ponce", "startsAt": "2027-01-10T02:00:00Z", "endsAt": "2027-01-10T10:00:00Z",
            "payType": "HOURLY", "payAmountCents": 1800, "estimatedTotalCents": 14400, "seats": 5, "seatsTaken": 0, "hired": 0, "applicationsOpen": 0,
            "requiredCredentialCodes": ["CPR", "IDENTITY"], "publishedAt": "2026-12-12T12:00:00Z", "expiresAt": "2027-01-09T22:00:00Z", "pausedReason": None,
            "closedAt": None, "createdAt": f"2026-12-{10 + n % 5:02d}T12:00:00Z"}
    base.update(over)
    return base


def appl(n, status, **over):
    live = status in ("SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED", "HIRED")
    base = {"id": uid(200 + n), "status": status, "createdAt": "2026-12-13T15:00:00Z", "selectedAt": None, "acceptanceDeadline": None, "acceptedAt": None,
            "hiredAt": None, "hireMode": None, "joinConsent": False,
            "displayName": ["María Ficticia", "Ana Ficticia", "Luz Ficticia", "Carmen Ficticia", "Rosa Ficticia", "Elena Ficticia", "Isabel Ficticia", "Nilda Ficticia", "Sonia Ficticia"][n % 9] if live else None,
            "residenceMunicipality": "Juana Díaz" if live else None, "headlineRole": "Cuidador/a" if live else None, "experienceBand": "3_5" if live else None,
            "languages": ["es", "en"] if live else None, "bio": "Experiencia en cuidado nocturno y movilidad (texto ficticio)." if live else None,
            "credentialsIncluded": 0, "contactShared": False}
    base.update(over)
    return base


def seed():
    o1, o2 = offer(1), offer(2, status="DRAFT", title="Relevo de fin de semana", role="Relevo (respiro familiar)", payType="PER_SHIFT", payAmountCents=12000,
                                estimatedTotalCents=12000, seats=1, publishedAt=None, expiresAt=None, municipality="Juana Díaz", requiredCredentialCodes=[], description=None)
    o3 = offer(3, status="PAUSED", pausedReason="REPORTS", title="Acompañante en Caguas", municipality="Caguas", seats=1)
    o4 = offer(4, status="PAUSED", pausedReason="IDENTITY", title="Asistente en centro diurno", careSetting="CENTRO_DIURNO", municipality="Mayagüez", seats=2)
    o5 = offer(5, status="FILLED", title="Turno de tarde", seats=1, payType="PER_SHIFT", payAmountCents=14000, estimatedTotalCents=14000)
    o6 = offer(6, status="CLOSED", title="Cuidado de día en Arecibo", municipality="Arecibo", closedAt="2026-12-11T12:00:00Z")
    o7 = offer(7, status="EXPIRED", title="Turno nocturno en Yauco", municipality="Yauco", seats=2)
    apps = {
        o1["id"]: [appl(1, "SUBMITTED", credentialsIncluded=2), appl(2, "SHORTLISTED"), appl(3, "SELECTED", selectedAt="2026-12-14T16:00:00Z", acceptanceDeadline="2026-12-16T16:00:00Z"),
                   appl(4, "ACCEPTED", joinConsent=True, acceptedAt="2026-12-14T18:00:00Z", credentialsIncluded=1),
                   appl(5, "ACCEPTED", joinConsent=False, contactShared=True, acceptedAt="2026-12-14T18:30:00Z"),
                   appl(6, "REJECTED"), appl(7, "HIRED", hireMode="IN_ETNARA", hiredAt="2026-12-12T12:00:00Z", joinConsent=True)],
        o3["id"]: [appl(8, "SUBMITTED")], o5["id"]: [appl(9, "HIRED", hireMode="EXTERNAL", hiredAt="2026-12-12T12:00:00Z", contactShared=True)],
        o7["id"]: [appl(10, "ACCEPTED", joinConsent=False, acceptedAt="2026-12-13T12:00:00Z")],
    }
    n1 = offer(11, title="Acompañante nocturno (solo Network)", municipality="Guaynabo", seats=2)
    apps[n1["id"]] = [appl(11, "ACCEPTED", joinConsent=False, contactShared=True, acceptedAt="2026-12-14T18:00:00Z"),
                      appl(12, "ACCEPTED", joinConsent=True, acceptedAt="2026-12-14T19:00:00Z"), appl(13, "SUBMITTED", credentialsIncluded=1)]
    return {ORG_CN: [o1, o2, o3, o4, o5, o6, o7], ORG_NO: [n1], ORG_C: []}, apps


class Backend:
    def __init__(self, scenario=None):
        self.s = dict(scenario or {})
        self.offers, self.apps = seed()
        if self.s.get("empty"):
            self.offers[ORG_CN] = []
        self.log = []
        self.next = 500

    # ---------------------------------------------------------------- helpers
    def _recount(self, o):
        apps = self.apps.get(o["id"], [])
        o["seatsTaken"] = sum(a["status"] in ("SELECTED", "ACCEPTED", "HIRED") for a in apps)
        o["hired"] = sum(a["status"] == "HIRED" for a in apps)
        o["applicationsOpen"] = sum(a["status"] in ("SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED") for a in apps)

    def _find_app(self, org, app_id):
        for o in self.offers.get(org, []):
            for a in self.apps.get(o["id"], []):
                if a["id"] == app_id:
                    return o, a
        return None, None

    def me(self):
        orgs = [copy.deepcopy(ORGS[o]) for o in self.s.get("orgs", [ORG_CN])]
        for o in orgs:
            if self.s.get("noProducts"):
                o.pop("products", None)
            if self.s.get("role"):
                o["roles"] = [self.s["role"]]
        return {"user": {"id": uid(9), "email": "admin.ficticia@example.invalid", "phone": None}, "platformAdmin": False, "organizations": orgs}

    # ---------------------------------------------------------------- router
    def handle(self, route):
        req = route.request
        path = req.url.replace(API, "").split("?")[0]
        method = req.method
        body = None
        if req.post_data:
            try:
                body = json.loads(req.post_data)
            except ValueError:
                body = req.post_data
        self.log.append({"method": method, "path": path, "body": body})

        def ok(data, status=200):
            route.fulfill(status=status, content_type="application/json", headers=CORS, body=json.dumps(data))

        def err(code, status):
            route.fulfill(status=status, content_type="application/json", headers=CORS, body=json.dumps({"error": code}))

        if method == "OPTIONS":
            return route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"})
        if path == "/me":
            return ok(self.me())
        if path == "/me/active-organization":
            org_id = (body or {}).get("organizationId")
            org = next((o for o in self.me()["organizations"] if o["id"] == org_id), None)
            return ok({"organization": {"id": org["id"], "name": org["name"], "organization_type": org["type"]}, "roles": org["roles"]}) if org else err("TENANT_ACCESS_DENIED", 403)
        if path == "/me/notifications":
            return ok(self.s.get("notifs", {"items": [], "nextCursor": None}))
        m = re.match(r"^/organizations/([^/]+)/network(/.*)?$", path)
        if m:
            return self.network(m.group(1), m.group(2) or "", method, body, ok, err, route)
        if method == "GET":
            return ok({"items": []})
        return ok({})

    def network(self, org, rest, method, body, ok, err, route):
        s = self.s
        if s.get("offline"):
            return route.abort("internetdisconnected")
        if s.get("soon"):
            return err("NOT_AVAILABLE", 404)
        if s.get("disabled"):
            return err("PRODUCT_NOT_AVAILABLE", 403)
        if s.get("serverError") and rest == "/identity":
            return err("INTERNAL", 500)
        offers = self.offers.setdefault(org, [])
        if rest == "/identity":
            return ok({"identityVerified": not s.get("noIdentity")})
        if rest == "/offers" and method == "GET":
            for o in offers:
                self._recount(o)
            return ok({"items": sorted(offers, key=lambda o: o["createdAt"], reverse=True)})
        if rest == "/offers" and method == "POST":
            if not isinstance(body, dict) or set(body) - OFFER_KEYS:
                return err("INVALID_PAYLOAD", 400)
            self.next += 1
            o = offer(0, **body)
            o.update({"id": uid(self.next), "status": "DRAFT", "publishedAt": None, "expiresAt": None, "pausedReason": None, "closedAt": None,
                      "createdAt": "2026-12-14T23:59:00Z", "seatsTaken": 0, "hired": 0, "applicationsOpen": 0})
            o["estimatedTotalCents"] = body["payAmountCents"] if body["payType"] == "PER_SHIFT" else None
            offers.append(o)
            return ok({"id": o["id"]}, 201)
        m = re.match(r"^/offers/([^/]+)(/[a-z]+)?$", rest)
        if m:
            o = next((x for x in offers if x["id"] == m.group(1)), None)
            if not o:
                return err("NETWORK_OFFER_NOT_FOUND", 404)
            sub = m.group(2) or ""
            self._recount(o)
            if sub == "" and method == "GET":
                return ok({"offer": o})
            if sub == "" and method == "PUT":
                if o["status"] != "DRAFT":
                    return err("NETWORK_OFFER_NOT_EDITABLE", 409)
                o.update(body)
                return ok({"id": o["id"]})
            if sub == "/publish":
                if s.get("noIdentity"):
                    return err("NETWORK_IDENTITY_REQUIRED", 409)
                if o["status"] != "DRAFT":
                    return err("NETWORK_OFFER_NOT_EDITABLE", 409)
                o.update({"status": "PUBLISHED", "publishedAt": "2026-12-14T23:59:00Z", "expiresAt": (body or {}).get("expiresAt") or o["startsAt"]})
                return ok({"status": "PUBLISHED", "expiresAt": o["expiresAt"]})
            if sub == "/resume":
                if o["status"] != "PAUSED" or o["pausedReason"] not in ("IDENTITY", "NETWORK_OFF", "SUSPENDED"):
                    return err("NETWORK_OFFER_NOT_RESUMABLE", 409)
                o.update({"status": "PUBLISHED", "pausedReason": None})
                return ok({"status": "PUBLISHED"})
            if sub == "/close":
                if o["status"] not in ("DRAFT", "PUBLISHED", "PAUSED", "FILLED"):
                    return err("NETWORK_OFFER_NOT_CLOSABLE", 409)
                o.update({"status": "CLOSED", "pausedReason": None, "closedAt": "2026-12-14T23:59:00Z"})
                for a in self.apps.get(o["id"], []):
                    if a["status"] in ("SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"):
                        a["status"] = "CLOSED"
                return ok({"status": "CLOSED"})
            if sub == "/applications":
                return ok({"items": [self._view(a) for a in self.apps.get(o["id"], [])]})
        m = re.match(r"^/applications/([^/]+)/([a-z]+)$", rest)
        if m:
            o, a = self._find_app(org, m.group(1))
            if not a:
                return err("NETWORK_APPLICATION_NOT_FOUND", 404)
            what = m.group(2)
            if what == "decision":
                act = (body or {}).get("action")
                if act == "SHORTLIST":
                    if a["status"] != "SUBMITTED":
                        return err("NETWORK_APPLICATION_STATE", 409)
                    a["status"] = "SHORTLISTED"
                elif act == "SELECT":
                    if a["status"] not in ("SUBMITTED", "SHORTLISTED"):
                        return err("NETWORK_APPLICATION_STATE", 409)
                    if o["status"] == "PAUSED":
                        return err("NETWORK_OFFER_PAUSED", 409)
                    if o["status"] != "PUBLISHED":
                        return err("NETWORK_OFFER_NOT_OPEN", 409)
                    self._recount(o)
                    if o["seatsTaken"] >= o["seats"]:
                        return err("NETWORK_OFFER_FULL", 409)
                    a.update({"status": "SELECTED", "selectedAt": "2026-12-14T23:59:00Z", "acceptanceDeadline": "2026-12-16T23:59:00Z"})
                elif act == "REJECT":
                    if a["status"] not in ("SUBMITTED", "SHORTLISTED", "SELECTED"):
                        return err("NETWORK_APPLICATION_STATE", 409)
                    a["status"] = "REJECTED"
                else:
                    return err("INVALID_PAYLOAD", 400)
                return ok({"status": a["status"]})
            if what == "hire":
                if a["status"] != "ACCEPTED":
                    return err("NETWORK_APPLICATION_STATE", 409)
                if o["status"] == "PAUSED":
                    return err("NETWORK_OFFER_PAUSED", 409)
                org_has_care = "CARE" in ORGS[org]["products"] and not s.get("careTurnedOff")
                if a["joinConsent"] and not org_has_care:
                    return err("NETWORK_HIRE_MODE_CHANGED", 409)
                a.update({"status": "HIRED", "hireMode": "IN_ETNARA" if a["joinConsent"] else "EXTERNAL", "hiredAt": "2026-12-14T23:59:00Z"})
                self._recount(o)
                if o["hired"] >= o["seats"] and o["status"] in ("PUBLISHED", "PAUSED"):
                    o["status"] = "FILLED"
                return ok({"status": "HIRED", "hireMode": a["hireMode"]})
            if what == "contact":
                if not a["contactShared"] or a["status"] not in ("ACCEPTED", "HIRED"):
                    return err("NETWORK_CONTACT_NOT_SHARED", 404)
                return ok({"contact": {"phone": "787-555-0100", "email": "contacto.ficticio@example.invalid"}})
            if what == "credentials":
                if s.get("walletOff"):
                    return err("NETWORK_CREDENTIALS_UNAVAILABLE", 409)
                if a["status"] not in ("SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"):
                    return ok({"items": []})
                items = [{"credentialTypeCode": "CPR", "credentialTypeName": "CPR Certification", "issuingEntityName": "Cruz Roja (ficticio)", "issuedAt": "2025-08-02",
                          "expiresAt": "2027-08-02", "status": "active", "verifiedByOrganization": True},
                         {"credentialTypeCode": "IDENTITY", "credentialTypeName": "Government-issued Identification", "issuingEntityName": None, "issuedAt": None,
                          "expiresAt": "2026-11-30", "status": "expired", "verifiedByOrganization": False}]
                return ok({"items": items[: a["credentialsIncluded"]]})
        return err("NETWORK_OFFER_NOT_FOUND", 404)

    @staticmethod
    def _view(a):
        v = dict(a)
        if v["status"] not in ("SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED", "HIRED"):
            for k in ("displayName", "residenceMunicipality", "headlineRole", "experienceBand", "languages", "bio"):
                v[k] = None
        return v


def admin_notifs():
    return {"items": [
        {"id": "n1", "type": "NETWORK_APPLICATION_ACCEPTED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": uid(204),
         "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-14T18:00:00Z", "readAt": None},
        {"id": "n2", "type": "NETWORK_APPLICATION_RECEIVED", "summary": "Notificación", "relatedEntityType": "network_application", "relatedEntityId": uid(201),
         "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-13T15:00:00Z", "readAt": None},
        {"id": "n3", "type": "NETWORK_OFFERS_PAUSED", "summary": "Notificación", "relatedEntityType": "network_offer", "relatedEntityId": uid(103),
         "careRecipientId": None, "shiftId": None, "workerMembershipId": None, "createdAt": "2026-12-12T15:00:00Z", "readAt": "2026-12-12T16:00:00Z"},
    ], "nextCursor": None}


def care_notifs():
    """Avisos de Care de siempre (para comprobar que la campana de una organización solo Care no cambia)."""
    return {"items": [
        {"id": "c1", "type": "SHIFT_LATE_ARRIVAL", "summary": "Turno sin llegada registrada (15 min)", "relatedEntityType": "shift", "relatedEntityId": uid(301),
         "careRecipientId": None, "shiftId": uid(301), "workerMembershipId": None, "createdAt": "2026-12-14T18:00:00Z", "readAt": None},
        {"id": "c2", "type": "CREDENTIAL_EXPIRING", "summary": "Credencial próxima a vencer", "relatedEntityType": "credential", "relatedEntityId": uid(302),
         "careRecipientId": None, "shiftId": None, "workerMembershipId": uid(303), "createdAt": "2026-12-13T15:00:00Z", "readAt": "2026-12-13T16:00:00Z"},
    ], "nextCursor": None}
