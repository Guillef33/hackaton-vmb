"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  CaiRangeRow,
  DispatchCheckRow,
  DocumentRow,
  DocumentType,
  GateResult,
  RequirementRow,
  RemitoRow,
} from "@/lib/compliance";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

const STATUS_LABEL: Record<string, string> = {
  valid: "Vigente",
  expiring: "Por vencer",
  expired: "Vencido",
  rejected: "Rechazado",
  pending: "Pendiente",
  deleted: "Eliminado",
  missing: "Falta",
};

const STATUS_STYLE: Record<string, string> = {
  valid:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  expiring:
    "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  expired: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  pending: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
  deleted: "bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-400",
  missing: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
};

const SEVERITY_STYLE: Record<string, string> = {
  B: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  W: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  I: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
};

const GATE_STYLE: Record<string, string> = {
  ready:
    "border-emerald-500/30 bg-emerald-500/[.06] text-emerald-900 dark:text-emerald-200",
  warning:
    "border-amber-500/30 bg-amber-500/[.06] text-amber-900 dark:text-amber-200",
  blocked:
    "border-red-500/30 bg-red-500/[.06] text-red-900 dark:text-red-200",
};

const SCOPE_LABEL: Record<string, string> = {
  company: "Empresa",
  vehicle: "Vehículo",
  person: "Persona",
  cargo: "Carga",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

type Tab = "documents" | "requirements" | "gate" | "remitos";

const TABS: { id: Tab; label: string }[] = [
  { id: "documents", label: "Documentos" },
  { id: "requirements", label: "Requisitos" },
  { id: "gate", label: "Gate de despacho" },
  { id: "remitos", label: "Remitos" },
];

export default function ComplianceWorkspace({
  slug,
  companyId,
  documents,
  documentTypes,
  requirements,
  caiRanges,
  remitos,
  checks,
  counts,
  vehicles,
  sites,
  editable,
}: {
  slug: string;
  companyId: string;
  documents: DocumentRow[];
  documentTypes: DocumentType[];
  requirements: RequirementRow[];
  caiRanges: CaiRangeRow[];
  remitos: RemitoRow[];
  checks: DispatchCheckRow[];
  counts: { total: number; valid: number; expiring: number; expired: number };
  vehicles: { id: string; plate: string }[];
  sites: { id: string; name: string }[];
  editable: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("documents");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [overrideCheckId, setOverrideCheckId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState("");

  const defaultDocType =
    documentTypes.find((type) => type.code === "ride") ?? documentTypes[0];
  const firstDocType = defaultDocType?.code ?? "";
  const [docType, setDocType] = useState(firstDocType);
  const [docScope, setDocScope] = useState<DocumentType["scope"]>(
    defaultDocType?.scope ?? "company",
  );
  const [docVehicle, setDocVehicle] = useState(vehicles[0]?.id ?? "");
  const [docPersonId, setDocPersonId] = useState("");
  const [docPersonName, setDocPersonName] = useState("");
  const [docCargo, setDocCargo] = useState("");
  const [docIssuer, setDocIssuer] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [docValidFrom, setDocValidFrom] = useState("");
  const [docValidTo, setDocValidTo] = useState("");
  const [docNotes, setDocNotes] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);

  const [reqDocType, setReqDocType] = useState(firstDocType);
  const [reqSeverity, setReqSeverity] = useState<"B" | "W" | "I">("B");
  const [reqOperator, setReqOperator] = useState("");
  const [reqCargo, setReqCargo] = useState("");
  const [reqService, setReqService] = useState("");
  const [reqWindow, setReqWindow] = useState("30");
  const [reqNotes, setReqNotes] = useState("");

  const [gateVehicle, setGateVehicle] = useState(vehicles[0]?.id ?? "");
  const [gateDriver, setGateDriver] = useState("");
  const [gateDriverDoc, setGateDriverDoc] = useState("");
  const [gateCargo, setGateCargo] = useState("");
  const [gateOperator, setGateOperator] = useState("");
  const [gateOrigin, setGateOrigin] = useState(sites[0]?.id ?? "");
  const [gateDestination, setGateDestination] = useState(sites[1]?.id ?? sites[0]?.id ?? "");
  const [gateResult, setGateResult] = useState<GateResult | null>(null);

  const activeCaiRanges = useMemo(
    () => caiRanges.filter((range) => range.status === "active"),
    [caiRanges],
  );
  const [caiRangeId, setCaiRangeId] = useState(activeCaiRanges[0]?.id ?? "");
  const [receiverName, setReceiverName] = useState("");
  const [receiverDoc, setReceiverDoc] = useState("");
  const [remitoOrigin, setRemitoOrigin] = useState("Base Neuquén");
  const [remitoDestination, setRemitoDestination] = useState("Añelo");
  const [remitoCargo, setRemitoCargo] = useState("");
  const [remitoQty, setRemitoQty] = useState("1");
  const [remitoUnit, setRemitoUnit] = useState("unidad");
  const [remitoVehicle, setRemitoVehicle] = useState("");
  const [remitoDriver, setRemitoDriver] = useState("");

  const selectedDocType = documentTypes.find((type) => type.code === docType);

  function resetMessages() {
    setError(null);
    setNotice(null);
  }

  async function refresh(message: string) {
    setNotice(message);
    router.refresh();
  }

  async function submitDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();

    if (!docFile) {
      setError("Adjuntá el archivo del documento.");
      return;
    }

    const form = new FormData();
    form.set("company_id", companyId);
    form.set("document_type_code", docType);
    form.set("scope_type", docScope);
    form.set(
      "scope_id",
      docScope === "company"
        ? companyId
        : docScope === "vehicle"
          ? docVehicle
          : docScope === "person"
            ? docPersonId
            : docCargo,
    );
    form.set(
      "scope_label",
      docScope === "vehicle"
        ? vehicles.find((vehicle) => vehicle.id === docVehicle)?.plate ?? ""
        : docScope === "person"
          ? docPersonName
          : docCargo,
    );
    form.set("issuer", docIssuer);
    form.set("document_number", docNumber);
    form.set("valid_from", docValidFrom);
    form.set("valid_to", docValidTo);
    form.set("notes", docNotes);
    form.set("file", docFile);

    setBusy("document");
    const response = await fetch("/api/compliance/documents", {
      method: "POST",
      body: form,
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo guardar el documento.");
      return;
    }

    setDocFile(null);
    setDocNumber("");
    setDocNotes("");
    await refresh("Documento cargado.");
  }

  async function submitRequirement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();
    setBusy("requirement");

    const response = await fetch("/api/compliance/requirements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        document_type_code: reqDocType,
        severity: reqSeverity,
        operator_name: reqOperator,
        cargo_type: reqCargo,
        service_type: reqService,
        valid_window_days: Number(reqWindow),
        notes: reqNotes,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo crear el requisito.");
      return;
    }

    await refresh("Requisito agregado.");
  }

  async function submitGate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();
    setBusy("gate");
    setGateResult(null);

    const response = await fetch("/api/compliance/gate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        vehicle_id: gateVehicle || null,
        driver_name: gateDriver,
        driver_document: gateDriverDoc,
        cargo_type: gateCargo,
        operator_name: gateOperator,
        origin_site_id: gateOrigin || null,
        destination_site_id: gateDestination || null,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { check?: GateResult; error?: string }
      | null;
    setBusy(null);

    if (!response.ok || !payload?.check) {
      setError(payload?.error ?? "No se pudo evaluar el despacho.");
      return;
    }

    setGateResult(payload.check);
    router.refresh();
  }

  async function submitRemito(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();

    if (!caiRangeId) {
      setError("No hay un rango de CAI activo para esta empresa.");
      return;
    }

    setBusy("remito");
    const response = await fetch("/api/remitos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        cai_range_id: caiRangeId,
        receiver_name: receiverName,
        receiver_doc: receiverDoc,
        origin: remitoOrigin,
        destination: remitoDestination,
        cargo: remitoCargo,
        qty: Number(remitoQty),
        unit: remitoUnit,
        vehicle_plate: remitoVehicle,
        driver_name: remitoDriver,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { remito?: { id: string }; error?: string }
      | null;
    setBusy(null);

    if (!response.ok || !payload?.remito) {
      setError(payload?.error ?? "No se pudo emitir el remito.");
      return;
    }

    router.push(`/empresas/${slug}/remitos/${payload.remito.id}`);
  }

  async function verifyDocument(id: string) {
    resetMessages();
    setBusy(id);
    const response = await fetch(
      `/api/compliance/documents/${id}?companyId=${companyId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify" }),
      },
    );
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo verificar.");
      return;
    }

    await refresh("Documento verificado.");
  }

  async function submitOverride(checkId: string) {
    resetMessages();
    setBusy(checkId);

    const response = await fetch(`/api/compliance/gate/${checkId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company_id: companyId, reason: overrideReason }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo registrar la excepción.");
      return;
    }

    setOverrideCheckId(null);
    setOverrideReason("");
    await refresh("Excepción registrada y auditada.");
  }

  async function deleteDocument(id: string) {    if (!window.confirm("¿Eliminar este documento del legajo?")) return;
    resetMessages();
    setBusy(id);
    const response = await fetch(
      `/api/compliance/documents/${id}?companyId=${companyId}`,
      { method: "DELETE" },
    );
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo eliminar.");
      return;
    }

    await refresh("Documento eliminado del legajo.");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Documentos" value={counts.total} />
        <SummaryCard label="Vigentes" value={counts.valid} tone="ok" />
        <SummaryCard label="Por vencer" value={counts.expiring} tone="warn" />
        <SummaryCard label="Vencidos" value={counts.expired} tone="bad" />
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border border-black/[.08] bg-black/[.02] p-1 dark:border-white/[.1] dark:bg-white/[.03]">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setTab(entry.id)}
            className={`rounded-md px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
              tab === entry.id
                ? "bg-foreground text-background"
                : "text-zinc-500 hover:text-foreground dark:text-zinc-400"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/[.06] px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/[.06] px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {tab === "documents" && (
        <section className="flex flex-col gap-5">
          {editable && (
            <form
              onSubmit={submitDocument}
              className="flex flex-col gap-4 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
            >
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
                Cargar documento
              </h3>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Tipo</span>
                  <select
                    className={inputClass}
                    value={docType}
                    onChange={(event) => {
                      const code = event.target.value;
                      setDocType(code);
                      const type = documentTypes.find((entry) => entry.code === code);
                      if (type) setDocScope(type.scope);
                    }}
                  >
                    {documentTypes.map((type) => (
                      <option key={type.code} value={type.code}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Alcance</span>
                  <select
                    className={inputClass}
                    value={docScope}
                    onChange={(event) =>
                      setDocScope(event.target.value as DocumentType["scope"])
                    }
                  >
                    <option value="company">Empresa</option>
                    <option value="vehicle">Vehículo</option>
                    <option value="person">Persona</option>
                    <option value="cargo">Carga</option>
                  </select>
                </label>

                {docScope === "vehicle" && (
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium">Vehículo</span>
                    <select
                      className={inputClass}
                      value={docVehicle}
                      onChange={(event) => setDocVehicle(event.target.value)}
                    >
                      {vehicles.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.plate}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {docScope === "person" && (
                  <>
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="font-medium">DNI / legajo</span>
                      <input
                        className={inputClass}
                        value={docPersonId}
                        onChange={(event) => setDocPersonId(event.target.value)}
                        required
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="font-medium">Nombre</span>
                      <input
                        className={inputClass}
                        value={docPersonName}
                        onChange={(event) => setDocPersonName(event.target.value)}
                      />
                    </label>
                  </>
                )}

                {docScope === "cargo" && (
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-medium">Tipo de carga</span>
                    <input
                      className={inputClass}
                      value={docCargo}
                      onChange={(event) => setDocCargo(event.target.value)}
                      placeholder="Áridos, OCTG, peligrosas..."
                      required
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Emisor</span>
                  <input
                    className={inputClass}
                    value={docIssuer}
                    onChange={(event) => setDocIssuer(event.target.value)}
                    placeholder="Aseguradora, ART, autoridad..."
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Número</span>
                  <input
                    className={inputClass}
                    value={docNumber}
                    onChange={(event) => setDocNumber(event.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Desde</span>
                  <input
                    className={inputClass}
                    type="date"
                    value={docValidFrom}
                    onChange={(event) => setDocValidFrom(event.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">
                    Hasta {selectedDocType?.requires_expiry ? "(obligatorio)" : ""}
                  </span>
                  <input
                    className={inputClass}
                    type="date"
                    value={docValidTo}
                    onChange={(event) => setDocValidTo(event.target.value)}
                    required={selectedDocType?.requires_expiry ?? false}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Archivo</span>
                  <input
                    className={inputClass}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(event) => setDocFile(event.target.files?.[0] ?? null)}
                    required
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  <span className="font-medium">Notas</span>
                  <input
                    className={inputClass}
                    value={docNotes}
                    onChange={(event) => setDocNotes(event.target.value)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy === "document"}
                className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
              >
                {busy === "document" ? "Guardando..." : "Guardar documento"}
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Documento</th>
                  <th className="px-4 py-3 font-medium">Alcance</th>
                  <th className="px-4 py-3 font-medium">Emisor / número</th>
                  <th className="px-4 py-3 font-medium">Vigencia</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Archivo</th>
                  {editable && <th className="px-4 py-3 font-medium">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
                {documents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={editable ? 7 : 6}
                      className="px-4 py-6 text-zinc-500"
                    >
                      Todavía no hay documentos cargados.
                    </td>
                  </tr>
                ) : (
                  documents.map((document) => (
                    <tr key={document.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{document.document_type_name}</p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {document.document_type_code}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{SCOPE_LABEL[document.scope_type]}</p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {document.scope_label ?? document.scope_id}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{document.issuer ?? "—"}</p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {document.document_number ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p>{formatDate(document.valid_from)}</p>
                        <p className="text-zinc-500">
                          hasta {formatDate(document.valid_to)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            STATUS_STYLE[document.effective_status] ??
                            STATUS_STYLE.pending
                          }`}
                        >
                          {STATUS_LABEL[document.effective_status] ??
                            document.effective_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {document.file_key ? (
                          <a
                            className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                            href={`/api/files/${document.file_key}?companyId=${companyId}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Ver archivo
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      {editable && (
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2 text-xs">
                            {document.status !== "active" && (
                              <button
                                type="button"
                                onClick={() => verifyDocument(document.id)}
                                disabled={busy === document.id}
                                className="text-emerald-700 hover:underline disabled:opacity-50 dark:text-emerald-400"
                              >
                                Verificar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteDocument(document.id)}
                              disabled={busy === document.id}
                              className="text-red-600 hover:underline disabled:opacity-50 dark:text-red-400"
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "requirements" && (
        <section className="flex flex-col gap-5">
          {editable && (
            <form
              onSubmit={submitRequirement}
              className="flex flex-col gap-4 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
            >
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
                Nuevo requisito
              </h3>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Documento</span>
                  <select
                    className={inputClass}
                    value={reqDocType}
                    onChange={(event) => setReqDocType(event.target.value)}
                  >
                    {documentTypes.map((type) => (
                      <option key={type.code} value={type.code}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Severidad</span>
                  <select
                    className={inputClass}
                    value={reqSeverity}
                    onChange={(event) =>
                      setReqSeverity(event.target.value as "B" | "W" | "I")
                    }
                  >
                    <option value="B">B — Bloquea</option>
                    <option value="W">W — Advierte</option>
                    <option value="I">I — Informa</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Operadora</span>
                  <input
                    className={inputClass}
                    value={reqOperator}
                    onChange={(event) => setReqOperator(event.target.value)}
                    placeholder="YPF, PAE, Vista..."
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Tipo de carga</span>
                  <input
                    className={inputClass}
                    value={reqCargo}
                    onChange={(event) => setReqCargo(event.target.value)}
                    placeholder="Áridos, OCTG, peligrosas..."
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Servicio</span>
                  <input
                    className={inputClass}
                    value={reqService}
                    onChange={(event) => setReqService(event.target.value)}
                    placeholder="Hot Shot, granel, residuos..."
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium">Ventana de aviso (días)</span>
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    value={reqWindow}
                    onChange={(event) => setReqWindow(event.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  <span className="font-medium">Notas</span>
                  <input
                    className={inputClass}
                    value={reqNotes}
                    onChange={(event) => setReqNotes(event.target.value)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy === "requirement"}
                className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
              >
                {busy === "requirement" ? "Guardando..." : "Agregar requisito"}
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Documento</th>
                  <th className="px-4 py-3 font-medium">Alcance</th>
                  <th className="px-4 py-3 font-medium">Operadora</th>
                  <th className="px-4 py-3 font-medium">Carga / servicio</th>
                  <th className="px-4 py-3 font-medium">Severidad</th>
                  <th className="px-4 py-3 font-medium">Aviso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
                {requirements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-zinc-500">
                      No hay requisitos configurados.
                    </td>
                  </tr>
                ) : (
                  requirements.map((requirement) => (
                    <tr key={requirement.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{requirement.document_type_name}</p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {requirement.rule_set_name} v{requirement.rule_set_version}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {SCOPE_LABEL[requirement.document_scope]}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {requirement.operator_name ?? "Todas"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p>{requirement.cargo_type ?? "Todas"}</p>
                        <p className="text-zinc-500">
                          {requirement.service_type ?? "Cualquier servicio"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            SEVERITY_STYLE[requirement.severity]
                          }`}
                        >
                          {requirement.severity}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {requirement.valid_window_days} días
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "gate" && (
        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <form
            onSubmit={submitGate}
            className="flex flex-col gap-4 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950"
          >
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
              Evaluar despacho
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Vehículo</span>
                <select
                  className={inputClass}
                  value={gateVehicle}
                  onChange={(event) => setGateVehicle(event.target.value)}
                  required
                >
                  <option value="">Seleccionar</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.plate}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Chofer</span>
                <input
                  className={inputClass}
                  value={gateDriver}
                  onChange={(event) => setGateDriver(event.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">DNI / legajo del chofer</span>
                <input
                  className={inputClass}
                  value={gateDriverDoc}
                  onChange={(event) => setGateDriverDoc(event.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Tipo de carga</span>
                <input
                  className={inputClass}
                  value={gateCargo}
                  onChange={(event) => setGateCargo(event.target.value)}
                  placeholder="Áridos, OCTG, peligrosas..."
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Operadora</span>
                <input
                  className={inputClass}
                  value={gateOperator}
                  onChange={(event) => setGateOperator(event.target.value)}
                  placeholder="Opcional"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Origen</span>
                <select
                  className={inputClass}
                  value={gateOrigin}
                  onChange={(event) => setGateOrigin(event.target.value)}
                >
                  <option value="">Sin sitio</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Destino</span>
                <select
                  className={inputClass}
                  value={gateDestination}
                  onChange={(event) => setGateDestination(event.target.value)}
                >
                  <option value="">Sin sitio</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy === "gate"}
              className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              {busy === "gate" ? "Evaluando..." : "Evaluar despacho"}
            </button>
          </form>

          <div className="flex flex-col gap-4">
            {gateResult && (
              <div
                className={`rounded-xl border p-4 ${GATE_STYLE[gateResult.result]}`}
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.16em]">
                  Resultado
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {gateResult.result === "ready"
                    ? "Listo para despachar"
                    : gateResult.result === "warning"
                      ? "Despacha con advertencia"
                      : "Bloqueado"}
                </p>
                <p className="mt-1 text-xs opacity-80">
                  {formatDateTime(gateResult.checked_at)}
                </p>

                <ul className="mt-4 flex flex-col gap-2">
                  {gateResult.reasons.map((reason) => (
                    <li
                      key={`${reason.requirement_id}-${reason.document_type_code}`}
                      className="flex items-start gap-2 rounded-md border border-black/[.08] bg-white/60 px-3 py-2 text-xs dark:border-white/[.1] dark:bg-black/20"
                    >
                      <span
                        className={`mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold ${
                          SEVERITY_STYLE[reason.severity]
                        }`}
                      >
                        {reason.severity}
                      </span>
                      <div>
                        <p className="font-medium">{reason.message}</p>
                        <p className="opacity-70">
                          {STATUS_LABEL[reason.status] ?? reason.status}
                          {reason.valid_to ? ` · ${formatDate(reason.valid_to)}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
                Últimos controles
              </h3>
              <ul className="mt-3 flex flex-col gap-2">
                {checks.length === 0 ? (
                  <li className="text-sm text-zinc-500">Sin controles todavía.</li>
                ) : (
                  checks.map((check) => (
                    <li
                      key={check.id}
                      className="flex flex-col gap-2 rounded-md border border-black/[.06] px-3 py-2 text-xs dark:border-white/[.08]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium">
                            {check.vehicle_plate ?? "Sin vehículo"} ·{" "}
                            {check.driver_name ?? "Sin chofer"}
                          </p>
                          <p className="text-zinc-500">
                            {check.cargo_type ?? "Sin carga"} ·{" "}
                            {formatDateTime(check.created_at)}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-1 font-mono text-[10px] uppercase ${
                            check.override_reason
                              ? GATE_STYLE.warning
                              : GATE_STYLE[check.result]
                          }`}
                        >
                          {check.override_reason ? "override" : check.result}
                        </span>
                      </div>

                      {check.override_reason ? (
                        <p className="rounded-md border border-amber-500/30 bg-amber-500/[.08] px-2 py-1 text-[11px] text-amber-800 dark:text-amber-300">
                          Excepción de {check.overridden_by ?? "—"}:{" "}
                          {check.override_reason}
                        </p>
                      ) : (
                        check.result === "blocked" &&
                        editable && (
                          <div className="flex flex-col gap-2">
                            {overrideCheckId === check.id ? (
                              <>
                                <textarea
                                  className={`${inputClass} min-h-16`}
                                  value={overrideReason}
                                  onChange={(event) =>
                                    setOverrideReason(event.target.value)
                                  }
                                  placeholder="Motivo de la excepción (mínimo 10 caracteres)"
                                />
                                <div className="flex gap-3">
                                  <button
                                    type="button"
                                    onClick={() => submitOverride(check.id)}
                                    disabled={
                                      busy === check.id ||
                                      overrideReason.trim().length < 10
                                    }
                                    className="text-amber-700 hover:underline disabled:opacity-50 dark:text-amber-400"
                                  >
                                    {busy === check.id
                                      ? "Registrando..."
                                      : "Confirmar excepción"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOverrideCheckId(null);
                                      setOverrideReason("");
                                    }}
                                    className="text-zinc-500 hover:underline"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setOverrideCheckId(check.id);
                                  setOverrideReason("");
                                }}
                                className="self-start text-amber-700 hover:underline dark:text-amber-400"
                              >
                                Autorizar excepción
                              </button>
                            )}
                          </div>
                        )
                      )}
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </section>
      )}

      {tab === "remitos" && (
        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <form
            onSubmit={submitRemito}
            className="flex flex-col gap-4 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950"
          >
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
              Emitir remito
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                <span className="font-medium">Rango de CAI</span>
                <select
                  className={inputClass}
                  value={caiRangeId}
                  onChange={(event) => setCaiRangeId(event.target.value)}
                  required
                >
                  <option value="">Seleccionar</option>
                  {activeCaiRanges.map((range) => (
                    <option key={range.id} value={range.id}>
                      PV {range.point_of_sale} · CAI {range.cai} ·{" "}
                      {range.next_number}/{range.end_number}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Destinatario</span>
                <input
                  className={inputClass}
                  value={receiverName}
                  onChange={(event) => setReceiverName(event.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">CUIT / DNI destinatario</span>
                <input
                  className={inputClass}
                  value={receiverDoc}
                  onChange={(event) => setReceiverDoc(event.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Origen</span>
                <input
                  className={inputClass}
                  value={remitoOrigin}
                  onChange={(event) => setRemitoOrigin(event.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Destino</span>
                <input
                  className={inputClass}
                  value={remitoDestination}
                  onChange={(event) => setRemitoDestination(event.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                <span className="font-medium">Carga</span>
                <input
                  className={inputClass}
                  value={remitoCargo}
                  onChange={(event) => setRemitoCargo(event.target.value)}
                  placeholder="Descripción de la mercadería"
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Cantidad</span>
                <input
                  className={inputClass}
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={remitoQty}
                  onChange={(event) => setRemitoQty(event.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Unidad</span>
                <input
                  className={inputClass}
                  value={remitoUnit}
                  onChange={(event) => setRemitoUnit(event.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Patente</span>
                <input
                  className={inputClass}
                  value={remitoVehicle}
                  onChange={(event) => setRemitoVehicle(event.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Chofer</span>
                <input
                  className={inputClass}
                  value={remitoDriver}
                  onChange={(event) => setRemitoDriver(event.target.value)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy === "remito"}
              className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              {busy === "remito" ? "Emitiendo..." : "Emitir remito"}
            </button>
          </form>

          <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
              Remitos emitidos
            </h3>
            <ul className="mt-3 flex flex-col gap-2">
              {remitos.length === 0 ? (
                <li className="text-sm text-zinc-500">Sin remitos todavía.</li>
              ) : (
                remitos.map((remito) => (
                  <li
                    key={remito.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-black/[.06] px-3 py-2 text-xs dark:border-white/[.08]"
                  >
                    <div>
                      <p className="font-mono font-medium">{remito.code}</p>
                      <p className="text-zinc-500">
                        {remito.receiver_name} · {formatDateTime(remito.issued_at)}
                      </p>
                    </div>
                    <Link
                      href={`/empresas/${slug}/remitos/${remito.id}`}
                      className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                    >
                      Abrir
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "neutral" | "ok" | "warn" | "bad";
}) {
  const toneClass =
    tone === "ok"
      ? "text-emerald-700 dark:text-emerald-300"
      : tone === "warn"
        ? "text-amber-700 dark:text-amber-300"
        : tone === "bad"
          ? "text-red-700 dark:text-red-300"
          : "text-foreground";

  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${toneClass}`}>
        {value}
      </p>
    </div>
  );
}
