"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BRAND } from "@/lib/brand";
import { askMemory } from "@/lib/ask-client";
import { DUR, EASE_OUT, OPEN_MEMORY_EVENT } from "@/lib/motion";
import type { AskResult } from "@/lib/types";
import { AnswerBody } from "./answer";
import { RobotIcon } from "./robot-icon";

export const SUGGESTIONS = [
  "Quels événements ont lieu en décembre 2026 ?",
  "Quelle est la capacité de la salle de conférence ?",
  "Quelles communautés sont partenaires de l'IFT ?",
  "Où en sont les conventions ?",
  "Combien d'événements sont documentés par un compte rendu ?",
];

const noop = () => () => {};
const isApple = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

type State = { status: "idle" } | { status: "loading"; question: string; partial: string } | { status: "done"; question: string; result: AskResult & { warning?: string } } | { status: "error"; question: string; message: string };

export function MemorySearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mac = useSyncExternalStore(noop, isApple, () => true);

  const ask = useCallback(async (q: string) => {
    const question = q.trim();
    if (question.length < 3) return;
    setOpen(true);
    setQuery(question);
    setState({ status: "loading", question, partial: "" });
    try {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const result = await askMemory(question, (partial) => setState({ status: "loading", question, partial }), controller.signal);
      setState({ status: "done", question, result });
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
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        aria-label={`Ouvrir la ${BRAND.memoryName}`}
        aria-haspopup="dialog"
        className="flex h-[38px] items-center gap-2 whitespace-nowrap rounded-[2px] border border-[#E2E8F0] bg-[#F4F5F9] px-3 text-[13.5px] font-medium text-[#334155] transition-colors hover:border-blue hover:text-blue md:pl-3 md:pr-1.5"
      >
        <RobotIcon className="size-[18px] shrink-0 text-blue" />
        <span className="hidden md:inline">{BRAND.memoryName}</span>
        <kbd className="hidden rounded-[2px] border border-[#E2E8F0] bg-white px-[7px] tabular-nums text-[10.5px] leading-[20px] text-[#64748B] md:inline">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id="memoire-pop"
            role="dialog"
            aria-label={BRAND.memoryName}
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4, transition: { duration: 0.14 } }}
            transition={{ duration: DUR.pop, ease: EASE_OUT }}
            style={{ transformOrigin: "top right" }}
            className="fixed inset-x-4 top-[120px] z-40 max-h-[calc(100dvh-136px)] overflow-y-auto rounded-card border border-line bg-white px-6 py-5 shadow-pop md:absolute md:inset-x-auto md:right-0 md:top-[48px] md:w-[540px]"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(query);
              }}
              className="search-row mb-4 flex items-center gap-2.5 border-b-2 border-[#CBD5E1] pb-0.5 transition-colors duration-200 focus-within:border-blue"
            >
              <Search aria-hidden className="size-4 shrink-0 text-blue" strokeWidth={1.6} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Demander à la ${BRAND.memoryName}…`}
                aria-label={`Demander à la ${BRAND.memoryName}`}
                className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none focus:outline-none focus-visible:outline-none placeholder:text-stone"
              />
            </form>
            {state.status === "idle" ? (
              <>
                <p className="mono-label">{BRAND.memoryName} · questions suggérées</p>
                <div className="mt-2.5 flex flex-col">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => void ask(s)} className="flex items-center justify-between gap-4 border-t border-line py-2.5 text-left text-[15px] font-medium leading-[22px] transition-colors hover:text-blue">
                      {s}
                      <ArrowRight aria-hidden className="size-4 shrink-0" strokeWidth={1.4} />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div aria-live="polite">
                <p className="mono-label">{BRAND.memoryName}</p>
                <h2 className="mb-2 mt-2.5 text-[18px] font-bold leading-[26px]">{state.question}</h2>
                {state.status === "loading" ? (
                  state.partial ? (
                    <p className="whitespace-pre-line text-[14.5px] leading-[23px] text-ink-2">{state.partial}</p>
                  ) : (
                    <p className="text-[14.5px] text-stone">Recherche dans les archives…</p>
                  )
                ) : null}
                {state.status === "loading" ? (
                  <button type="button" onClick={() => abortRef.current?.abort()} className="mt-2 text-[12.5px] font-medium text-ink-2 underline underline-offset-[3px] hover:text-blue">
                    Annuler
                  </button>
                ) : null}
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
