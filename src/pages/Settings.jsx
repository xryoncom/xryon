import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Trash2, Sparkles, Camera, User, AlertTriangle, Search, X, Check, Moon, Sun } from "lucide-react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { api } from "../api/client";
import { useAuth } from "../lib/AuthContext";
import { getSetting, setSetting, checkPremium, isWebSearchOn, isRichCardsOn, isJoyfulOn, onSettingChange } from "../lib/settings";
import { isGlassOn, getGlassIntensity, GLASS_INTENSITIES } from "../lib/glass";
import { MODELS, MODEL_GROUPS, PREMIUM_MODELS, DEFAULT_FREE_MODEL } from "../lib/models";
import { MODEL_ICONS } from "../lib/modelIcons";
import { getModelUsage, onModelUsage } from "../lib/modelUsage";
import { MODELS as CODEX_MODELS } from "../components/xyron/codex/codexUtils";
import { setDarkMode as applyDarkMode, isDarkMode } from "../lib/theme";
import GptLimitModal from "../components/xyron/GptLimitModal";
import SettingsNav, { SETTINGS_NAV } from "../components/xyron/SettingsNav";
import UsagePanel from "../components/xyron/UsagePanel";
import AccountPanel from "../components/xyron/AccountPanel";
import MemoryPanel from "../components/xyron/MemoryPanel";
import MatureModeCard from "../components/xyron/MatureModeCard";
import DeveloperCard from "../components/xyron/DeveloperCard";
import SwitchAccountPanel from "../components/xyron/SwitchAccountPanel";
import ProjectsPanel from "../components/xyron/ProjectsPanel";
import TelegramPanel from "../components/xyron/TelegramPanel";
import BotsPanel from "../components/xyron/BotsPanel";
import { InvitePanel, DevApiPanel } from "../components/xyron/GrowthPanels";
import { PromptGalleryPanel, TeamsPanel } from "../components/xyron/SocialPanels";
import { TwoFactorPanel, DevicesPanel, ChatLockPanel, ExportPanel } from "../components/xyron/SafetyPanels";
import { CreditsPanel } from "../components/xyron/PaymentPanels";

const FONT_SIZES = [
  { key: "sm", label: "Small" },
  { key: "md", label: "Medium" },
  { key: "lg", label: "Large" },
];

const PERSONA_OPTIONS = [
  { key: "concise", label: "Concise" },
  { key: "detailed", label: "Detailed" },
  { key: "creative", label: "Creative" },
  { key: "professional", label: "Professional" },
];

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`xs-toggle relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-blue-500" : "bg-neutral-700"}`}
    >
      <span className={`pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? "translate-x-5" : "translate-x-0"}`} />
    </button>
  );
}

// Names for usage keys: chat models use their name, Codex models use "codex:<id>".
const USAGE_NAMES = Object.fromEntries([
  ...MODELS.map((m) => [m.name, m.name]),
  ...CODEX_MODELS.map((m) => [`codex:${m.id}`, `${m.name} (Codex)`]),
]);

function UsageLine({ u }) {
  if (!u || u.month === 0) return <span className="mt-1 block text-[11px] text-neutral-600">Not used yet</span>;
  return <span className="mt-1 block text-[11px] text-neutral-500">Today {u.today} · 7 days {u.week} · 30 days {u.month}</span>;
}

function UsageSummary({ usage, names }) {
  const rows = Object.entries(usage)
    .map(([key, u]) => ({ key, label: names[key] || key, ...u }))
    .filter((r) => r.month > 0)
    .sort((a, b) => b.week - a.week || b.month - a.month);
  const weekTotal = rows.reduce((sum, r) => sum + r.week, 0);
  const todayTotal = rows.reduce((sum, r) => sum + r.today, 0);
  return (
    <div className="glass-surface rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-500">Your usage</p>
          <p className="mt-1 text-2xl font-semibold text-white">{weekTotal} <span className="text-sm font-normal text-neutral-500">messages in 7 days</span></p>
        </div>
        <div className="text-right">
          <p className="text-xs text-neutral-500">Today</p>
          <p className="text-lg font-semibold text-white">{todayTotal}</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-xs text-neutral-500">Send a message to start tracking usage for each model.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.slice(0, 6).map((r) => {
            const pct = weekTotal ? Math.round((r.week / weekTotal) * 100) : 0;
            return (
              <li key={r.key}>
                <div className="flex justify-between gap-3 text-xs">
                  <span className="truncate text-neutral-200">{r.label}</span>
                  <span className="shrink-0 text-neutral-500">{r.week} · {pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[11px] text-neutral-600">Counted on this device. Bars show each model's share of the last 7 days.</p>
    </div>
  );
}

function GlassCard({ children, className = "" }) {
  return (
    <div className={`glass-surface rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-xl ${className}`}>
      {children}
    </div>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [searchParams] = useSearchParams();
  const [activeNav, setActiveNav] = useState(() => {
    const tab = searchParams.get("tab");
    return tab && SETTINGS_NAV.some((n) => n.key === tab) ? tab : "general";
  });
  const [fontSize, setFontSize] = useState(getSetting("fontSize", "md"));
  const [persona, setPersona] = useState(getSetting("persona", "concise"));
  const [webSearch, setWebSearch] = useState(isWebSearchOn);
  const [richCards, setRichCards] = useState(isRichCardsOn);
  const [joyful, setJoyful] = useState(isJoyfulOn);
  const [glassOn, setGlassOn] = useState(isGlassOn);
  const [glassLevel, setGlassLevel] = useState(getGlassIntensity);
  const [codexModel, setCodexModel] = useState(() => getSetting("codexModel", "vortyx_pulse"));
  const [usage, setUsage] = useState(getModelUsage);
  useEffect(() => onModelUsage(() => setUsage(getModelUsage())), []);
  const [imageModel, setImageModel] = useState(() => getSetting("imageModel", "Xryon Ximage"));
  useEffect(() => onSettingChange(() => { setWebSearch(isWebSearchOn()); setRichCards(isRichCardsOn()); setJoyful(isJoyfulOn()); }), []);
  // Coming from the chat's model picker (/settings?tab=model&group=reasoning): jump to that group.
  useEffect(() => {
    const group = searchParams.get("group");
    if (activeNav !== "model" || !group) return undefined;
    const t = setTimeout(() => document.getElementById(`model-group-${group}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    return () => clearTimeout(t);
  }, [activeNav, searchParams]);
  const [systemPrompt, setSystemPrompt] = useState(getSetting("systemPrompt", ""));
  const [darkMode, setDarkMode] = useState(isDarkMode);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [user, setUser] = useState(null);
  const [uploadingPic, setUploadingPic] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [search, setSearch] = useState("");
  const [notifEmail, setNotifEmail] = useState(getSetting("notifEmail", "on") === "on");
  const [notifPush, setNotifPush] = useState(getSetting("notifPush", "off") === "on");
  const [voiceSpeed, setVoiceSpeed] = useState(getSetting("voiceSpeed", "normal"));
  const [autoFix, setAutoFix] = useState(getSetting("autoFix", "on") === "on");
  const [trustedContact, setTrustedContact] = useState(getSetting("trustedContact", ""));
  const [model, setModel] = useState(getSetting("selectedModel", DEFAULT_FREE_MODEL));
  const [isPremium, setIsPremium] = useState(null); // null = still checking; premium models stay locked until resolved
  const [lockedModel, setLockedModel] = useState(null);

  useEffect(() => {
    api.auth.isAuthenticated().then((authed) => {
      if (authed) api.auth.me().then(setUser).catch(() => {});
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    checkPremium().then((v) => { if (!cancelled) setIsPremium(Boolean(v)); }).catch(() => { if (!cancelled) setIsPremium(false); });
    return () => { cancelled = true; };
  }, []);

  // A saved premium-only choice on an account that no longer has Premium quietly goes back to the free model.
  useEffect(() => {
    if (isPremium === null || isPremium) return;
    if (PREMIUM_MODELS.includes(model)) { setModel(DEFAULT_FREE_MODEL); setSetting("selectedModel", DEFAULT_FREE_MODEL); }
  }, [isPremium, model]);

  const chooseModel = (name, premiumOnly) => {
    if (premiumOnly && !isPremium) { setLockedModel(name); return; }
    setModel(name);
    setSetting("selectedModel", name);
  };

  const saveFontSize = (val) => { setFontSize(val); setSetting("fontSize", val); };
  const savePersona = (val) => { setPersona(val); setSetting("persona", val); };
  const saveImageModel = (val) => { setImageModel(val); setSetting("imageModel", val); };
  const saveSystemPrompt = (val) => { setSystemPrompt(val); setSetting("systemPrompt", val); };
  const saveDarkMode = (val) => { setDarkMode(val); applyDarkMode(val); };

  const uploadProfilePic = async (file) => {
    setUploadingPic(true);
    try {
      const { file_url } = await api.integrations.Core.UploadFile({ file });
      await api.auth.updateMe({ profile_pic_url: file_url });
      setUser((prev) => ({ ...prev, profile_pic_url: file_url }));
    } catch (e) { console.error(e); }
    setUploadingPic(false);
  };

  const clearAll = async () => {
    setClearing(true);
    try {
      const convos = await api.entities.Conversation.list("-created_date", 100);
      for (const c of convos) {
        await api.entities.Message.deleteMany({ conversation_id: c.id });
      }
      await api.entities.Conversation.deleteMany({});
      setCleared(true);
    } catch (e) { console.error(e); }
    setClearing(false);
  };

  const deleteAccount = async () => {
    setDeleting(true); setDeleteError("");
    try {
      await api.auth.deleteAccount();
      await logout(); // clears the in-memory session exactly like the Log out button
      setDeleted(true);
      setTimeout(() => navigate("/login", { replace: true }), 1000);
    } catch (e) {
      setDeleteError(e.message || "Couldn't delete your account. Please try again.");
    }
    setDeleting(false);
  };

  const currentLabel = SETTINGS_NAV.find((n) => n.key === activeNav)?.label || "Settings";

  return (
    <div className="min-h-screen bg-[#08080a] text-neutral-100">
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
        <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-neutral-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to chat
        </Link>

        <div className="flex flex-col gap-6 md:flex-row">
          {/* Glass sidebar nav */}
          <div className="w-full shrink-0 md:w-60">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-3 backdrop-blur-xl">
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search settings"
                  className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-xs text-neutral-200 outline-none placeholder:text-neutral-600"
                />
              </div>
              <div className="max-h-[60vh] space-y-0.5 overflow-y-auto sidebar-scroll md:max-h-[70vh]">
                <SettingsNav activeNav={activeNav} onSelect={setActiveNav} search={search} />
              </div>
            </div>
          </div>

          {/* Main content */}
          <div className="min-w-0 flex-1">
            <h1 className="mb-6 text-2xl font-bold tracking-tight">{currentLabel}</h1>

            {activeNav === "general" && (
              <div className="space-y-4">
                <GlassCard>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/10 text-neutral-200">
                        {darkMode ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-neutral-100">White theme</p>
                        <p className="text-xs text-neutral-500">{darkMode ? "Off — Xyron is using the dark theme." : "On — Xyron is using the white theme."}</p>
                      </div>
                    </div>
                    <Toggle label="White theme" checked={!darkMode} onChange={(on) => saveDarkMode(!on)} />
                  </div>
                </GlassCard>
                {user ? (
                  <GlassCard>
                    <div className="flex items-center gap-4">
                      {user.profile_pic_url ? (
                        <img src={user.profile_pic_url} alt="" className="h-14 w-14 rounded-2xl object-cover" />
                      ) : (
                        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10">
                          <User className="h-6 w-6 text-neutral-400" />
                        </div>
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium text-white">{user.full_name || "User"}</p>
                        <p className="text-xs text-neutral-500">{user.email || user.phone}</p>
                      </div>
                      <label className="cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) uploadProfilePic(file);
                            e.target.value = "";
                          }}
                        />
                        <div className="flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs text-neutral-300 transition-colors hover:bg-white/5">
                          <Camera className="h-3.5 w-3.5" />
                          {uploadingPic ? "Uploading…" : "Change photo"}
                        </div>
                      </label>
                    </div>
                  </GlassCard>
                ) : (
                  <GlassCard>
                    <p className="text-sm text-neutral-400">You're using Xyron as a guest.</p>
                    <Link to="/login" className="mt-3 inline-block text-sm text-violet-300 hover:text-violet-200">
                      Sign in or create an account →
                    </Link>
                  </GlassCard>
                )}
                <Link to="/premium">
                  <div className="flex items-center gap-4 rounded-2xl border border-violet-500/20 bg-gradient-to-r from-violet-500/10 to-fuchsia-500/10 p-5 transition-colors hover:from-violet-500/15 hover:to-fuchsia-500/15">
                    <div className="grid h-10 w-10 place-items-center rounded-2xl bg-violet-500/20">
                      <Sparkles className="h-5 w-5 text-violet-300" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-white">Upgrade to Premium</p>
                      <p className="text-xs text-neutral-400">From $3.99/month — unlimited messages & image generation</p>
                    </div>
                  </div>
                </Link>
              </div>
            )}

            {activeNav === "model" && (
              <div className="space-y-3" role="radiogroup" aria-label="Model">
                <p className="text-sm text-neutral-400">One place for every model. Chat and Codex each keep their own pick.</p>
                <UsageSummary usage={usage} names={USAGE_NAMES} />
                {MODEL_GROUPS.map((g) => (
                <section key={g.key} id={`model-group-${g.key}`} className="scroll-mt-20 space-y-3">
                  <div className="pt-2">
                    <p className={`text-xs font-semibold uppercase tracking-wider ${searchParams.get("group") === g.key ? "text-white" : "text-neutral-400"}`}>{g.label}</p>
                    <p className="text-xs text-neutral-600">{g.desc}</p>
                  </div>
                {MODELS.filter((m) => m.group === g.key).map(({ name, desc, premium, icon }) => {
                  const ModelIcon = MODEL_ICONS[icon];
                  const selected = model === name;
                  const locked = premium && !isPremium;
                  return (
                    <button
                      key={name}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => chooseModel(name, premium)}
                      className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${selected ? "border-emerald-400/40 bg-emerald-400/10" : "border-white/10 bg-white/[0.03] hover:bg-white/5"}`}
                    >
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${selected ? "border-emerald-400 bg-emerald-400 text-black" : "border-white/25"}`}>
                        {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                      </span>
                      {ModelIcon && <ModelIcon className="h-5 w-5 shrink-0 text-neutral-300" strokeWidth={1.75} aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-medium text-white">
                          {name}
                          {locked && <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-amber-300">PRO</span>}
                        </span>
                        <span className="mt-0.5 block text-xs text-neutral-500">{desc}</span>
                        <UsageLine u={usage[name]} />
                      </span>
                    </button>
                  );
                })}
                </section>
                ))}
                <section id="model-group-codex" className="scroll-mt-20 space-y-3">
                  <div className="pt-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Codex</p>
                    <p className="text-xs text-neutral-600">Used when you build with Codex</p>
                  </div>
                  {CODEX_MODELS.map((m) => {
                    const selected = codexModel === m.id;
                    const locked = !m.free && !isPremium;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          if (locked) { setLockedModel(m.name); return; }
                          setCodexModel(m.id);
                          setSetting("codexModel", m.id);
                        }}
                        className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${selected ? "border-emerald-400/40 bg-emerald-400/10" : "border-white/10 bg-white/[0.03] hover:bg-white/5"}`}
                      >
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${selected ? "border-emerald-400 bg-emerald-400 text-black" : "border-white/25"}`}>
                          {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-sm font-medium text-white">
                            {m.name}
                            {locked && <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-amber-300">PRO</span>}
                          </span>
                          <span className="mt-0.5 block text-xs text-neutral-500">{m.desc}</span>
                          <UsageLine u={usage[`codex:${m.id}`]} />
                        </span>
                      </button>
                    );
                  })}
                </section>
                <GptLimitModal open={!!lockedModel} onClose={() => setLockedModel(null)} lockedModel={lockedModel} />
              </div>
            )}

            {activeNav === "notifications" && (
              <div className="space-y-4">
                <GlassCard>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-neutral-200">Email notifications</p>
                      <p className="text-xs text-neutral-500">Receive updates about your account.</p>
                    </div>
                    <Toggle checked={notifEmail} onChange={(v) => { setNotifEmail(v); setSetting("notifEmail", v ? "on" : "off"); }} />
                  </div>
                </GlassCard>
                <GlassCard>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-neutral-200">Push notifications</p>
                      <p className="text-xs text-neutral-500">Get notified on your device.</p>
                    </div>
                    <Toggle checked={notifPush} onChange={(v) => { setNotifPush(v); setSetting("notifPush", v ? "on" : "off"); }} />
                  </div>
                </GlassCard>
              </div>
            )}

            {activeNav === "personalization" && (
              <div className="space-y-4">
                <GlassCard>
                  <p className="mb-3 text-sm text-neutral-400">Message text size</p>
                  <div className="flex gap-2">
                    {FONT_SIZES.map((s) => (
                      <button
                        key={s.key}
                        onClick={() => saveFontSize(s.key)}
                        className={`flex-1 rounded-xl border px-4 py-2.5 text-sm transition-colors ${
                          fontSize === s.key ? "border-white/25 bg-white/10 text-white" : "border-white/10 text-neutral-400 hover:bg-white/5"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </GlassCard>
                <GlassCard>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-neutral-200">Web search</p>
                      <p className="text-xs text-neutral-500">Look up every question live, so answers about news, scores, prices and weather are current.</p>
                    </div>
                    <Toggle checked={webSearch} onChange={(v) => setSetting("webSearch", v ? "on" : "off")} />
                  </div>
                </GlassCard>
                <GlassCard>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-neutral-200">Rich text cards</p>
                      <p className="text-xs text-neutral-500">Show prompts, reports, option lists and question forms as cards instead of plain text.</p>
                    </div>
                    <Toggle checked={richCards} onChange={(v) => setSetting("richCards", v ? "on" : "off")} />
                  </div>
                </GlassCard>
                <GlassCard>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-neutral-200">Joyful mode 🎉</p>
                      <p className="text-xs text-neutral-500">Replies sound warm, upbeat and playful, with a few emojis. Off by default; code and serious topics stay calm.</p>
                    </div>
                    <Toggle checked={joyful} onChange={(v) => setSetting("joyful", v ? "on" : "off")} />
                  </div>
                </GlassCard>
                <GlassCard>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-neutral-200">Glass UI</p>
                      <p className="text-xs text-neutral-500">Frosted, see-through panels on phone and laptop. On by default.</p>
                    </div>
                    <Toggle checked={glassOn} onChange={(v) => { setGlassOn(v); setSetting("glassUi", v ? "on" : "off"); }} />
                  </div>
                  {glassOn && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {GLASS_INTENSITIES.map((level) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => { setGlassLevel(level); setSetting("glassIntensity", level); }}
                          aria-pressed={glassLevel === level}
                          className={`rounded-full border px-3.5 py-1.5 text-xs capitalize transition ${glassLevel === level ? "border-white/40 bg-white text-black" : "border-white/10 text-neutral-400 hover:text-white"}`}
                        >
                          {level}
                        </button>
                      ))}
                    </div>
                  )}
                </GlassCard>
                <MatureModeCard Toggle={Toggle} GlassCard={GlassCard} />
                <GlassCard>
                  <p className="text-sm text-neutral-200">Image model</p>
                  <p className="mb-3 text-xs text-neutral-500">Choose which model makes your images.</p>
                  <div className="flex flex-wrap gap-2">
                    {["Xryon Ximage", "Xryon Studio"].map((name) => (
                      <button
                        key={name}
                        onClick={() => saveImageModel(name)}
                        className={`rounded-xl border px-4 py-2.5 text-sm transition-colors ${
                          imageModel === name ? "border-white/25 bg-white/10 text-white" : "border-white/10 text-neutral-400 hover:bg-white/5"
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </GlassCard>
                <GlassCard>
                  <p className="mb-3 text-sm text-neutral-400">Response style</p>
                  <div className="flex flex-wrap gap-2">
                    {PERSONA_OPTIONS.map((p) => (
                      <button
                        key={p.key}
                        onClick={() => savePersona(p.key)}
                        className={`rounded-xl border px-4 py-2.5 text-sm transition-colors ${
                          persona === p.key ? "border-white/25 bg-white/10 text-white" : "border-white/10 text-neutral-400 hover:bg-white/5"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </GlassCard>
                <GlassCard>
                  <p className="mb-1 text-sm text-neutral-200">Custom instructions</p>
                  <p className="mb-3 text-xs text-neutral-500">Tell the AI how you'd like it to respond. Applied to every new message.</p>
                  <Textarea
                    value={systemPrompt}
                    onChange={(e) => saveSystemPrompt(e.target.value)}
                    placeholder="e.g. Always answer in bullet points and avoid jargon…"
                    className="min-h-[100px] rounded-xl border-white/10 bg-white/5 text-sm text-neutral-200 placeholder:text-neutral-600"
                  />
                </GlassCard>
              </div>
            )}

            {activeNav === "voice" && (
              <div className="space-y-4">
                <GlassCard>
                  <p className="mb-3 text-sm text-neutral-400">Voice speed</p>
                  <div className="flex gap-2">
                    {["slow", "normal", "fast"].map((s) => (
                      <button
                        key={s}
                        onClick={() => { setVoiceSpeed(s); setSetting("voiceSpeed", s); }}
                        className={`flex-1 rounded-xl border px-4 py-2.5 text-sm capitalize transition-colors ${
                          voiceSpeed === s ? "border-white/25 bg-white/10 text-white" : "border-white/10 text-neutral-400 hover:bg-white/5"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </GlassCard>
                <GlassCard>
                  <p className="text-xs text-neutral-600">Voice-to-text is available on premium subscriptions. Use the mic button in the chat composer to dictate messages.</p>
                </GlassCard>
              </div>
            )}

            {activeNav === "billing" && (
              <GlassCard>
                <div className="flex items-center gap-3">
                  <Sparkles className="h-5 w-5 text-violet-300" />
                  <div className="flex-1">
                    <p className="text-sm text-neutral-200">Manage your subscription</p>
                    <p className="text-xs text-neutral-500">View plans, update payment methods, and manage billing.</p>
                  </div>
                </div>
                <Link to="/premium" className="mt-4 block rounded-xl bg-white px-4 py-2.5 text-center text-sm font-medium text-neutral-900 hover:bg-neutral-200">
                  View plans
                </Link>
              </GlassCard>
            )}

            {activeNav === "projects" && (user ? <ProjectsPanel /> : (
              <GlassCard>
                <p className="text-sm text-neutral-400">Sign in to see your deployed projects, buy domains and top up your wallet.</p>
                <Link to="/login" className="mt-3 inline-block text-sm text-violet-300 hover:text-violet-200">Sign in →</Link>
              </GlassCard>
            ))}

            {activeNav === "devadmin" && <DeveloperCard />}
            {activeNav === "bots" && <BotsPanel user={user} />}

            {activeNav === "invite" && <InvitePanel user={user} />}

            {activeNav === "gallery" && <PromptGalleryPanel user={user} />}

            {activeNav === "teams" && <TeamsPanel user={user} />}

            {activeNav === "credits" && <CreditsPanel user={user} />}

            {activeNav === "devapi" && <DevApiPanel user={user} />}

            {activeNav === "usage" && <UsagePanel />}

            {activeNav === "memory" && <MemoryPanel />}

            {activeNav === "data" && (
              <div className="space-y-3">
                <ExportPanel user={user} />
                <GlassCard>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-neutral-200">Clear all conversations</p>
                      <p className="text-xs text-neutral-500">Permanently delete every chat and message.</p>
                    </div>
                    <Button variant="destructive" onClick={clearAll} disabled={clearing} className="rounded-xl bg-red-500/90 hover:bg-red-500">
                      {clearing ? "Clearing…" : <Trash2 className="h-4 w-4" />}
                    </Button>
                  </div>
                  {cleared && <p className="mt-3 text-sm text-green-400">All conversations deleted.</p>}
                </GlassCard>
                <GlassCard>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-neutral-200">Auto-fix errors</p>
                      <p className="text-xs text-neutral-500">Vortyx Pulse automatically fixes code errors in Codex.</p>
                    </div>
                    <Toggle checked={autoFix} onChange={(v) => { setAutoFix(v); setSetting("autoFix", v ? "on" : "off"); }} />
                  </div>
                </GlassCard>
              </div>
            )}

            {activeNav === "security" && (
              <div className="space-y-4">
                <GlassCard>
                  <p className="text-sm text-neutral-200">Account security</p>
                  <p className="mt-1 text-xs text-neutral-500">Manage your password and login methods.</p>
                  {user ? (
                    <Link to="/forgot-password" className="mt-3 inline-block text-sm text-violet-300 hover:text-violet-200">
                      Reset password →
                    </Link>
                  ) : (
                    <Link to="/login" className="mt-3 inline-block text-sm text-violet-300 hover:text-violet-200">
                      Sign in →
                    </Link>
                  )}
                </GlassCard>
                <TwoFactorPanel user={user} />
                <ChatLockPanel />
                <DevicesPanel user={user} />
                <TelegramPanel user={user} />
              </div>
            )}

            {activeNav === "trusted" && (
              <GlassCard>
                <p className="mb-3 text-sm text-neutral-400">Trusted contact</p>
                <p className="mb-3 text-xs text-neutral-500">Add a trusted email that can help recover your account.</p>
                <input
                  value={trustedContact}
                  onChange={(e) => { setTrustedContact(e.target.value); setSetting("trustedContact", e.target.value); }}
                  placeholder="trusted@email.com"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-neutral-200 outline-none placeholder:text-neutral-600"
                />
              </GlassCard>
            )}

            {activeNav === "switch" && <SwitchAccountPanel user={user} />}

            {activeNav === "account" && (
              <AccountPanel user={user} onUserChange={setUser} onDeleteAccount={deleteAccount} deleting={deleting} deleted={deleted} deleteError={deleteError} />
            )}

          </div>
        </div>
      </div>
    </div>
  );
}


