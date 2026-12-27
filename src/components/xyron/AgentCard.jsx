import React, { useState } from "react";
import { Check, ChevronDown, Loader2, X } from "lucide-react";

// Adds or updates one step in the live list.
export function upsertStep(list = [], ev) {
  const next = [...list];
  const i = next.findIndex((s) => s.id === ev.id);
  const row = { id: ev.id, tool: ev.tool, label: ev.label, status: ev.status, ms: ev.ms };
  if (i >= 0) next[i] = { ...next[i], ...row };
  else next.push(row);
  return next;
}

// Renders [text](/path) and [text](https://...) as links; everything else as plain text.
function Inline({ text }) {
  const parts = [];
  const re = /\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]+)\)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(<a key={m.index} href={m[2]} className="underline decoration-white/40 underline-offset-4 hover:text-white">{m[1]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function StepRow({ s }) {
  const icon = s.status === "running"
    ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-300" />
    : s.status === "error"
      ? <X className="h-3.5 w-3.5 shrink-0 text-red-400" />
      : <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />;
  return (
    <li className="flex items-center gap-2 text-xs text-neutral-400">
      {icon}
      <span className="min-w-0 truncate">{s.label}</span>
      {s.ms ? <span className="ml-auto shrink-0 text-neutral-600">{(s.ms / 1000).toFixed(1)}s</span> : null}
    </li>
  );
}

// The agent's answer: live steps while it works, the result, approval buttons for actions, then next steps.
export default function AgentCard({ agent, onPick, onDecide }) {
  const [open, setOpen] = useState(false);
  const steps = agent.steps || [];
  const running = agent.status === "running";
  const failed = agent.status === "error";
  const partial = agent.status === "partial";
  const waiting = agent.status === "approval" && !!agent.pending;
  const totalMs = steps.reduce((sum, s) => sum + (s.ms || 0), 0);
  const count = `${steps.length} step${steps.length === 1 ? "" : "s"}`;

  const header = running ? `Working… ${count}`
    : waiting ? "Waiting for your approval"
      : failed ? "Stopped with an error"
        : partial ? `Stopped before finishing · ${count}`
          : `Finished · ${count} · ${(totalMs / 1000).toFixed(1)}s`;

  return (
    <div className="space-y-3">
      <div className="glass-surface rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm">
        <div className="flex items-center gap-2 text-neutral-200">
          {running ? <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
            : waiting ? <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
              : failed ? <X className="h-4 w-4 text-red-400" />
                : <Check className="h-4 w-4 text-emerald-300" />}
          <span>{header}</span>
        </div>
        {running && steps.length > 0 && <ul className="mt-2 space-y-1.5">{steps.map((s) => <StepRow key={s.id} s={s} />)}</ul>}
        {!running && steps.length > 0 && (
          <>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-2 flex items-center gap-1 text-xs text-neutral-400 hover:text-white">
              <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} /> {open ? "Hide steps" : "Show steps"}
            </button>
            {open && <ul className="mt-2 space-y-1.5">{steps.map((s) => <StepRow key={s.id} s={s} />)}</ul>}
          </>
        )}
      </div>

      {!running && agent.reply && (
        <div className="glass-surface whitespace-pre-wrap rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[15px] leading-relaxed text-neutral-100">
          <Inline text={agent.reply} />
        </div>
      )}

      {waiting && (
        <div className="flex gap-2">
          <button type="button" onClick={() => onDecide?.(agent.pending.id, true)} className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black hover:bg-neutral-200">Approve</button>
          <button type="button" onClick={() => onDecide?.(agent.pending.id, false)} className="rounded-full border border-white/15 px-5 py-2 text-sm text-neutral-200 hover:bg-white/10">Deny</button>
        </div>
      )}

      {!running && !waiting && agent.next?.length > 0 && (
        <div className="space-y-2">
          {agent.next.map((label, i) => (
            <button
              key={`${i}-${label}`}
              type="button"
              onClick={() => onPick?.(label, agent.reply)}
              className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left text-sm text-neutral-200 transition hover:bg-white/10"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white/10 text-xs text-neutral-300">{i + 1}</span>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
