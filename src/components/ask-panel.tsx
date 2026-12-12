"use client";

import Link from "next/link";
import { useState } from "react";
import type { AskResult } from "@/lib/types";
import { buttonClass } from "./ui";

const SUGGESTIONS = [
  "Quelles conventions arrivent à échéance ?",
  "Combien de participants aux événements numériques en 2026 ?",
  "Quels événements a-t-on co-organisés avec le Ciné-Club de Lomé ?",
];

type Turn = { question: string; result?: AskResult & { warning?: string }; error?: string };

/** Rend « [2] » cliquable vers la source correspondante. */
function AnswerText({ text, count, turnIndex }: { text: string; count: number; turnIndex: number }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className="whitespace-pre-line leading-6">
      {parts.map((p, i) => {
        const n = Number(p.match(/^\[(\d+)\]$/)?.[1]);
        return n >= 1 && n <= count ? (
          <a key={i} href={`#source-${turnIndex}-${n}`} className="font-mono text-xs text-accent hover:underline">
            [{n}]
          </a>
        ) : (
          <span key={i}>{p}</span>
        );
      })}
    </p>
  );
}

export function AskPanel() {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);

  async function ask(q: string) {
    const value = q.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setQuestion("");
    setTurns((t) => [...t, { question: value }]);
    try {
      const res = await fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: value }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Réponse indisponible. Réessayez.");
      setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, result: data } : turn)));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Réponse indisponible. Réessayez.";
      setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, error: message } : turn)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {turns.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-[13px] text-fg-2 hover:bg-surface-2">
              {s}
            </button>
          ))}
        </div>
      ) : null}
      <ol className="flex flex-col gap-6">
        {turns.map((turn, ti) => (
          <li key={ti} className="rounded-panel border border-line bg-surface">
            <p className="border-b border-line px-5 py-3 font-medium">{turn.question}</p>
            <div className="px-5 py-4">
              {turn.error ? (
                <p role="alert" className="text-err">{turn.error}</p>
              ) : turn.result ? (
                <div className="flex flex-col gap-4">
                  <AnswerText text={turn.result.answer} count={turn.result.citations.length} turnIndex={ti} />
                  {turn.result.citations.length ? (
                    <div>
                      <p className="mb-2 text-xs text-muted">
                        Réponse établie à partir de {turn.result.citations.length} fiche{turn.result.citations.length > 1 ? "s" : ""}
                        {turn.result.source === "modele" ? " (recherche intégrée)" : ""}.
                      </p>
                      <ol className="flex flex-col gap-2">
                        {turn.result.citations.map((c, i) => (
                          <li key={c.id} id={`source-${ti}-${i + 1}`} className="scroll-mt-6 rounded-control border border-line px-3 py-2 text-[13px] target:border-accent target:bg-accent-soft">
                            <span className="font-mono text-xs text-muted">[{i + 1}]</span>{" "}
                            <Link href={c.href} className="font-medium text-accent hover:underline">
                              {c.title}
                            </Link>
                            <p className="mt-1 text-fg-2">{c.extrait}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                  {turn.result.warning ? <p className="text-xs text-warn">{turn.result.warning}</p> : null}
                </div>
              ) : (
                <p className="text-muted">Recherche dans les archives…</p>
              )}
            </div>
          </li>
        ))}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-2"
      >
        <label htmlFor="question" className="sr-only">
          Votre question
        </label>
        <input
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Posez une question sur les événements, les communautés ou les conventions…"
          className={buttonClass.field}
        />
        <button type="submit" disabled={busy || question.trim().length < 3} className={buttonClass.primary}>
          Envoyer
        </button>
      </form>
    </div>
  );
}
