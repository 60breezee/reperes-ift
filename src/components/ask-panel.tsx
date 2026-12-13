"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { askMemory } from "@/lib/ask-client";
import { BRAND } from "@/lib/brand";
import type { AskResult } from "@/lib/types";
import { AnswerBody } from "./answer";
import { SUGGESTIONS } from "./memory-search";
import { buttonClass } from "./ui";

type Turn = { question: string; partial?: string; result?: AskResult & { warning?: string }; error?: string };

export function AskPanel({ initialQuestion }: { initialQuestion?: string }) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  async function ask(q: string) {
    const value = q.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setQuestion("");
    setTurns((t) => [...t, { question: value }]);
    try {
      abortRef.current = new AbortController();
      const data = await askMemory(value, (partial) => setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, partial } : turn))), abortRef.current.signal);
      setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, result: data, partial: undefined } : turn)));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Réponse indisponible. Réessayez.";
      setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, error: message } : turn)));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialQuestion && !asked.current) {
      asked.current = true;
      void ask(initialQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex flex-col gap-4 sm:flex-row sm:items-end"
      >
        <label className="min-w-0 flex-1">
          <span className="mono-label">Votre question</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Programmation, espaces, organisations partenaires…"
            className="mt-2 h-14 w-full rounded-card border border-line bg-white px-4 text-[18px] font-semibold text-ink outline-none transition-[border-color,box-shadow] focus-visible:shadow-[0_0_0_3px_rgb(53_88_162/0.14)] placeholder:font-normal placeholder:text-stone-2 hover:border-line-strong focus:border-blue"
          />
        </label>
        <button type="submit" disabled={busy || question.trim().length < 3} className={buttonClass.primary}>
          Interroger <ArrowRight aria-hidden className="size-4" strokeWidth={1.4} />
        </button>
      </form>

      {turns.length === 0 ? (
        <div>
          <p className="mono-label">Questions suggérées</p>
          <div className="mt-2.5 flex flex-col">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => void ask(s)} className="flex items-center justify-between gap-4 border-t border-line py-3 text-left text-[16px] font-medium leading-[24px] transition-colors last:border-b hover:text-blue">
                {s}
                <ArrowRight aria-hidden className="size-4 shrink-0" strokeWidth={1.4} />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <ol className="flex flex-col gap-10">
        {[...turns].reverse().map((turn, ri) => {
          const ti = turns.length - 1 - ri;
          return (
            <li key={ti} className="border-t border-line pt-5" aria-live={ri === 0 ? "polite" : undefined}>
              <p className="mono-label">{BRAND.memoryName} · question {ti + 1}</p>
              <h2 className="mb-3 mt-2 text-[24px] font-bold leading-[32px] tracking-[-0.02em]">{turn.question}</h2>
              {turn.error ? (
                <p role="alert" className="text-err">{turn.error}</p>
              ) : turn.result ? (
                <>
                  <AnswerBody result={turn.result} idPrefix={`src-${ti}`} />
                  {turn.result.citations.length ? (
                    <p className="mt-3 text-[12.5px] text-stone">
                      {turn.result.citations.length} source{turn.result.citations.length > 1 ? "s" : ""} citée{turn.result.citations.length > 1 ? "s" : ""}
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  {turn.partial ? <p className="whitespace-pre-line text-[16px] leading-[27px] text-ink-2">{turn.partial}</p> : <p className="text-stone">Recherche dans les archives…</p>}
                  {ri === 0 && busy ? (
                    <button type="button" onClick={() => abortRef.current?.abort()} className="mt-3 text-[13px] font-medium text-ink-2 underline underline-offset-4 hover:text-blue">
                      Annuler
                    </button>
                  ) : null}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
