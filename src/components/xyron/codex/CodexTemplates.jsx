import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, X, Search } from "lucide-react";
import { TEMPLATES, TEMPLATE_CATEGORIES } from "./codexTemplates";

const THUMB_W = 1280; // the page is laid out at this width, then scaled down to fit its card

// Shows the template's real page as a live, scaled-down preview.
// The iframe only mounts while its card is near the screen, so a long gallery stays light.
function LiveThumb({ doc, title }) {
  const boxRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [scale, setScale] = useState(0.25);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "300px" });
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / THUMB_W));
    io.observe(el);
    ro.observe(el);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden bg-white">
      {inView && (
        <iframe
          title={`${title} preview`}
          sandbox="allow-scripts"
          srcDoc={doc}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: THUMB_W, height: THUMB_W * 0.625, transform: `scale(${scale})` }}
        />
      )}
    </div>
  );
}

// Templates that run in a terminal show their opening code instead of a page.
function CodeThumb({ t }) {
  const snippet = t.files[0].content.split("\n").slice(0, 14).join("\n");
  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#1e293b] via-[#111827] to-[#0b0f19] p-4">
      <pre className="codex-mono whitespace-pre text-[10.5px] leading-[1.6] text-emerald-200/80">{snippet}</pre>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0b0f19] to-transparent" />
    </div>
  );
}

function TemplateCard({ t, featured, onOpen }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(t)}
      className={`glass-surface group flex flex-col overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#171717] text-left transition duration-300 hover:-translate-y-1 hover:border-white/25 hover:shadow-2xl hover:shadow-black/50 ${featured ? "lg:col-span-2" : ""}`}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/10 bg-black">
        {t.preview ? <LiveThumb doc={t.files[0].content} title={t.name} /> : <CodeThumb t={t} />}
        <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md">{t.category}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="text-[15px] font-semibold text-white">{t.name}</h3>
        <p className="line-clamp-2 text-[13px] leading-relaxed text-neutral-400">{t.description}</p>
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          {t.tech.map((x) => <span key={x} className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-neutral-400">{x}</span>)}
        </div>
      </div>
    </button>
  );
}

// Template gallery. Every template is a set of real source files. "Use template"
// copies them into your own Codex project; nothing is run.
export default function CodexTemplates({ open, onClose, onUse, busy }) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") (selected ? setSelected(null) : onClose()); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected, onClose]);

  useEffect(() => { if (!open) { setSelected(null); setCategory("All"); setQuery(""); } }, [open]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEMPLATES.filter((t) =>
      (category === "All" || t.category === category) &&
      (!q || `${t.name} ${t.description} ${t.tech.join(" ")}`.toLowerCase().includes(q))
    );
  }, [category, query]);

  if (!open) return null;

  const previewDoc = selected?.preview ? selected.files[0].content : null;

  return createPortal(
    <div className="fixed inset-0 z-[230] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Template gallery"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-[2rem] border border-white/10 bg-[#141414] text-white shadow-2xl sm:max-h-[90vh] sm:rounded-[2rem]"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          {selected && (
            <button type="button" onClick={() => setSelected(null)} aria-label="Back to templates" className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-neutral-300 hover:bg-white/5">
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{selected ? selected.name : "Templates"}</h2>
            {!selected && <p className="hidden text-xs text-neutral-500 sm:block">Start from a working project. Every card is a live preview.</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="ml-auto grid h-9 w-9 place-items-center rounded-full border border-white/10 text-neutral-300 hover:bg-white/5">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!selected && (
          <>
            <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {["All", ...TEMPLATE_CATEGORIES].map((c) => {
                  const count = c === "All" ? TEMPLATES.length : TEMPLATES.filter((t) => t.category === c).length;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition ${category === c ? "bg-white text-black" : "bg-white/[0.05] text-neutral-400 hover:text-white"}`}
                    >
                      {c} <span className="opacity-60">{count}</span>
                    </button>
                  );
                })}
              </div>
              <label className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm text-neutral-300 sm:w-64">
                <Search className="h-4 w-4 shrink-0 text-neutral-500" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search templates"
                  aria-label="Search templates"
                  className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-neutral-600"
                />
              </label>
            </div>

            <div className="grid gap-4 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((t, i) => (
                <TemplateCard
                  key={t.id}
                  t={t}
                  featured={i === 0 && category === "All" && !query}
                  onOpen={setSelected}
                />
              ))}
              {list.length === 0 && <p className="col-span-full py-16 text-center text-sm text-neutral-500">No templates match “{query}”.</p>}
            </div>
          </>
        )}

        {selected && (
          <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[1.4fr_1fr]">
            <div className="min-h-[16rem] overflow-hidden rounded-2xl border border-white/10 bg-black md:min-h-[24rem]">
              {previewDoc ? (
                // Sandboxed: scripts may run, but the page has no access to Xyron, its cookies or storage.
                <iframe title={`${selected.name} preview`} sandbox="allow-scripts" srcDoc={previewDoc} className="h-full min-h-[16rem] w-full bg-white md:min-h-[24rem]" />
              ) : (
                <div className="p-5 text-sm text-neutral-400">
                  <p className="font-medium text-white">No browser preview</p>
                  <p className="mt-2 text-xs leading-relaxed">This is a {selected.tech.join(" / ")} project that runs in a terminal, not in a browser. Use the template to copy its files into the editor.</p>
                  <pre className="mt-4 max-h-64 overflow-auto rounded-xl bg-white/5 p-3 text-[11px] leading-relaxed text-neutral-300">{selected.files[0].content.split("\n").slice(0, 18).join("\n")}{"\n…"}</pre>
                </div>
              )}
            </div>

            <div className="space-y-4 text-sm">
              <p className="text-neutral-300">{selected.description}</p>
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-neutral-500">Technology</h3>
                <p className="mt-1 text-neutral-300">{selected.tech.join(", ")}</p>
              </div>
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-neutral-500">Needs</h3>
                <p className="mt-1 text-neutral-300">{selected.deps}</p>
              </div>
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-neutral-500">Secrets / environment variables</h3>
                <p className="mt-1 text-neutral-300">{selected.env}</p>
              </div>
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-neutral-500">Files</h3>
                <ul className="mt-1 space-y-0.5 text-neutral-300">
                  {selected.files.map((f) => <li key={f.name} className="codex-mono text-xs">{f.name}</li>)}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onUse(selected)}
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition hover:bg-neutral-200 disabled:opacity-60"
              >
                <Check className="h-4 w-4" /> {busy ? "Adding files…" : "Use this template"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
