"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BRAND } from "@/lib/brand";
import { DUR, EASE_OUT, OPEN_MEMORY_EVENT } from "@/lib/motion";
import type { AskResult } from "@/lib/types";
import { AnswerBody } from "./answer";

export const SUGGESTIONS = [
  "Quelles conventions sont à renouveler ?",
  "Quels événements avec le Ciné-Club de Lomé ?",
  "Combien de participants aux rencontres numériques en 2026 ?",
];

const noop = () => () => {};
const isApple = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

type State = { status: "idle" } | { status: "loading"; question: string } | { status: "done"; question: string; result: AskResult & { warning?: string } } | { status: "error"; question: string; message: string };

export function MemorySearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mac = useSyncExternalStore(noop, isApple, () => true);

  const ask = useCallback(async (q: string) => {
    const question = q.trim();
    if (question.length < 3) return;
    setOpen(true);
    setQuery(question);
    setState({ status: "loading", question });
    try {
      const res = await fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Réponse indisponible. Réessayez.");
      setState({ status: "done", question, result: data });
    } catch (error) {
      setState({ status: "error", question, message: error instanceof Error ? error.message : "Réponse indisponible. Réessayez." });
    }
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    function onOpen(e: Event) {
      const question = (e as CustomEvent<{ question?: string }>).detail?.question;
      setOpen(true);
      if (question) void ask(question);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    function onPointer(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_MEMORY_EVENT, onOpen);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_MEMORY_EVENT, onOpen);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [ask]);

  const close = () => setOpen(false);

  return (
    <div ref={rootRef} className="relative">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(query);
        }}
        className="hidden h-10 w-[272px] items-center gap-2.5 border-b border-line-strong text-stone transition-colors focus-within:border-ink xl:flex 2xl:w-[330px]"
      >
        <Search aria-hidden className="size-4 shrink-0" strokeWidth={1.4} />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={`Demander à la ${BRAND.memoryName}…`}
          aria-label={`Demander à la ${BRAND.memoryName}`}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-stone"
        />
        <kbd className="rounded-[4px] border border-line-strong px-1.5 font-mono text-[11px] leading-[18px] text-stone">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </form>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        aria-label={`Ouvrir la ${BRAND.memoryName}`}
        className="grid size-10 place-items-center rounded-full border border-line-strong text-ink-2 xl:hidden"
      >
        <Search aria-hidden className="size-4" strokeWidth={1.4} />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id="memoire-pop"
            role="dialog"
            aria-label={BRAND.memoryName}
            initial={{ opacity: 0, scale: 0.98, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4, transition: { duration: 0.14 } }}
            transition={{ duration: DUR.pop, ease: EASE_OUT }}
            style={{ transformOrigin: "top right" }}
            className="fixed inset-x-4 top-[76px] z-40 max-h-[calc(100dvh-96px)] overflow-y-auto rounded-[12px] border border-line bg-paper-2 px-6 py-5 shadow-pop xl:absolute xl:inset-x-auto xl:right-0 xl:top-[52px] xl:w-[520px]"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(query);
              }}
              className="mb-2 flex items-center gap-2.5 border-b border-line-strong xl:hidden"
            >
              <Search aria-hidden className="size-4 shrink-0 text-stone" strokeWidth={1.4} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Votre question…"
                aria-label={`Demander à la ${BRAND.memoryName}`}
                className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-stone"
              />
            </form>
            {state.status === "idle" ? (
              <>
                <p className="mono-label">{BRAND.memoryName} · questions suggérées</p>
                <div className="mt-2.5 flex flex-col">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => void ask(s)} className="flex items-center justify-between gap-4 border-t border-line py-2.5 text-left font-serif text-[20px] leading-[26px] transition-colors hover:text-blue">
                      {s}
                      <ArrowRight aria-hidden className="size-4 shrink-0" strokeWidth={1.4} />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div aria-live="polite">
                <p className="mono-label">{BRAND.memoryName}</p>
                <h2 className="mb-2 mt-2.5 font-serif text-[26px] leading-[30px]">{state.question}</h2>
                {state.status === "loading" ? <p className="text-[14.5px] text-stone">Recherche dans les archives…</p> : null}
                {state.status === "error" ? <p role="alert" className="text-[14.5px] text-err">{state.message}</p> : null}
                {state.status === "done" ? <AnswerBody result={state.result} idPrefix="pop-src" onNavigate={close} compact /> : null}
                <div className="mt-3 flex items-center justify-between gap-4 text-[12.5px] text-stone">
                  <button type="button" onClick={() => { setState({ status: "idle" }); setQuery(""); }} className="underline underline-offset-[3px] hover:text-ink">
                    Nouvelle question
                  </button>
                  <Link href={`/recherche?q=${encodeURIComponent(state.question)}`} onClick={close} className="underline underline-offset-[3px] hover:text-ink">
                    Ouvrir dans la page Recherche
                  </Link>
                </div>
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
