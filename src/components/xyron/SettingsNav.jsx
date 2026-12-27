import React from "react";
import {
  User, Sparkles, Bell, Mic, CreditCard, BarChart3,
  Database, Lock, UserCheck, UserCog, Brain, Cpu, ArrowLeftRight, Rocket, Bot, Gift, Code2, Users, Receipt, BookOpen, ChevronRight, Send,
} from "lucide-react";

// Every settings page. The key is what Settings.jsx switches on, so keep keys stable.
export const SETTINGS_NAV = [
  { key: "general", label: "General", icon: User },
  { key: "devadmin", label: "Dave Tech", icon: Send },
  { key: "personalization", label: "Personalization", icon: Sparkles },
  { key: "model", label: "Models & usage", icon: Cpu },
  { key: "memory", label: "Memory", icon: Brain },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "voice", label: "Voice", icon: Mic },
  { key: "bots", label: "Bots", icon: Bot },
  { key: "invite", label: "Invite & share", icon: Gift },
  { key: "devapi", label: "Developer API", icon: Code2 },
  { key: "gallery", label: "Prompt gallery", icon: BookOpen },
  { key: "teams", label: "Team workspaces", icon: Users },
  { key: "projects", label: "Projects & Domains", icon: Rocket },
  { key: "billing", label: "Billing", icon: CreditCard },
  { key: "credits", label: "Credits & receipts", icon: Receipt },
  { key: "usage", label: "Usage and limits", icon: BarChart3 },
  { key: "data", label: "Data Controls", icon: Database },
  { key: "security", label: "Security", icon: Lock },
  { key: "trusted", label: "Trusted Contact", icon: UserCheck },
  { key: "account", label: "Account", icon: UserCog },
  { key: "switch", label: "Switch Account", icon: ArrowLeftRight },
];

// Grouped the way the list reads on a phone: one rounded card per group, like the ChatGPT settings screen.
const GROUPS = [
  { title: null, keys: ["account", "switch"] },
  { title: "Customize", keys: ["personalization", "memory", "model"] },
  { title: "General", keys: ["general", "notifications", "voice", "usage", "billing", "credits"] },
  { title: "Privacy & security", keys: ["security", "trusted", "data"] },
  { title: "Build & share", keys: ["bots", "devapi", "projects", "teams", "gallery", "invite"] },
];

const byKey = Object.fromEntries(SETTINGS_NAV.map((x) => [x.key, x]));

function Row({ item, active, onSelect, first }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(item.key)}
      className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left text-sm transition-colors ${first ? "" : "border-t border-white/10"} ${
        active ? "bg-white/10 text-white" : "text-neutral-200 hover:bg-white/5"
      }`}
    >
      <Icon className="h-[18px] w-[18px] shrink-0 text-neutral-300" strokeWidth={1.75} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-neutral-600" />
    </button>
  );
}

export default function SettingsNav({ activeNav, onSelect, search = "" }) {
  const q = search.trim().toLowerCase();

  // While searching, show one flat card with every match.
  if (q) {
    const matches = SETTINGS_NAV.filter((x) => x.label.toLowerCase().includes(q));
    return (
      <div className="glass-surface overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        {matches.length === 0 && <p className="px-4 py-3 text-xs text-neutral-500">No settings match.</p>}
        {matches.map((item, i) => <Row key={item.key} item={item} active={activeNav === item.key} onSelect={onSelect} first={i === 0} />)}
      </div>
    );
  }

  return (
    <nav className="space-y-4">
      {GROUPS.map((group, gi) => (
        <div key={gi} className="space-y-1.5">
          {group.title && <p className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{group.title}</p>}
          <div className="glass-surface overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            {group.keys.map((key, i) => (
              <Row key={key} item={byKey[key]} active={activeNav === key} onSelect={onSelect} first={i === 0} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
