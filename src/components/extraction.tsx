"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SPACES } from "@/lib/labels";
import type { Event, ExtractedData, IftSpace } from "@/lib/types";
import { buttonClass } from "./ui";

interface ExtractionResponse {
  extracted: ExtractedData;
  detection: { space: IftSpace | null; communities: { id: string; name: string }[]; startDate: string | null; title: string };
  createdEvent: Event | null;
  document: { id: string } | null;
  engine: "ia" | "modele";
  warning?: string;
}

async function postExtract(body: Record<string, unknown>): Promise<ExtractionResponse> {
  const res = await fetch("/api/ai/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Extraction impossible.");
  return data;
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-1 text-[13px] font-medium text-fg">{title}</h4>
      <ul className="list-disc pl-5 text-fg-2">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function ExtractionResult({ data }: { data: ExtractionResponse }) {
  const x = data.extracted;
  return (
    <div className="flex flex-col gap-4 rounded-panel border border-line bg-bg p-4 text-[13px]">
      {data.warning ? <p className="text-warn">{data.warning}</p> : null}
      <p>
        <span className="font-medium">Objet : </span>
        {x.objet}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <List title="Parties" items={x.parties.map((p) => `${p.nom} (${p.role})`)} />
        <List
          title="Dates"
          items={[
            x.dateSignature ? `Signature : ${x.dateSignature}` : "",
            x.periode.debut ? `Période : ${x.periode.debut} → ${x.periode.fin ?? "?"}` : "",
          ].filter(Boolean)}
        />
        <List title="Engagements de l'IFT" items={x.engagementsIft} />
        <List title="Engagements du partenaire" items={x.engagementsPartenaire} />
        <List title="Moyens et budget" items={x.moyens.map((m) => m.description)} />
        <List title="Échéances" items={x.echeances.map((e) => `${e.date ?? "sans date"} — ${e.libelle}`)} />
      </div>
      <List title="Points de vigilance" items={x.pointsVigilance} />
      <p className="border-t border-line pt-3 text-fg-2">
        Détecté : espace <strong>{data.detection.space ? SPACES[data.detection.space].label : "non identifié"}</strong>, communautés{" "}
        <strong>{data.detection.communities.map((c) => c.name).join(", ") || "aucune"}</strong>.
      </p>
      {data.createdEvent ? (
        <p className="text-ok">
          Fiche créée en statut « À valider » :{" "}
          <Link href={`/evenements/${data.createdEvent.slug}`} className="font-medium underline">
            {data.createdEvent.title}
          </Link>
        </p>
      ) : null}
      <details>
        <summary className="cursor-pointer text-muted">Données JSON</summary>
        <pre className="mt-2 max-h-72 overflow-auto rounded bg-surface p-3 font-mono text-xs">{JSON.stringify(x, null, 2)}</pre>
      </details>
    </div>
  );
}

export function IngestionForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [createRecord, setCreateRecord] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractionResponse | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await postExtract({ text, title: title || undefined, createRecord, save: true }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 px-5 py-4">
      <label className="flex flex-col gap-1 text-[13px] text-fg-2">
        Titre (facultatif)
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={buttonClass.field} placeholder="Ex. Convention Notion Togo 2027" />
      </label>
      <label className="flex flex-col gap-1 text-[13px] text-fg-2">
        Texte du programme, de la convention ou du compte rendu
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          required
          minLength={40}
          className="rounded-control border border-line-strong bg-surface p-3 text-sm text-fg focus-visible:border-accent focus-visible:outline-none"
          placeholder="Collez ici le texte du document…"
        />
      </label>
      <label className="flex items-center gap-2 text-fg-2">
        <input type="checkbox" checked={createRecord} onChange={(e) => setCreateRecord(e.target.checked)} />
        Créer la fiche événement correspondante (statut « À valider »)
      </label>
      <div>
        <button type="submit" disabled={busy || text.trim().length < 40} className={buttonClass.primary}>
          {busy ? "Analyse en cours…" : "Analyser et archiver"}
        </button>
      </div>
      {error ? <p role="alert" className="text-err">{error}</p> : null}
      {result ? <ExtractionResult data={result} /> : null}
    </form>
  );
}

export function ExtractButton({ documentId }: { documentId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractionResponse | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <button
          type="button"
          disabled={busy}
          className={buttonClass.secondary}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              setResult(await postExtract({ documentId, save: true }));
            } catch (err) {
              setError(err instanceof Error ? err.message : "Extraction impossible.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Analyse…" : "Extraire les informations clés"}
        </button>
      </div>
      {error ? <p role="alert" className="text-err">{error}</p> : null}
      {result ? <ExtractionResult data={result} /> : null}
    </div>
  );
}
