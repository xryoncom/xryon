import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowUpRight, AudioLines, ChevronLeft, Code2, HelpCircle, Hexagon,
  Image as ImageIcon, MessageSquare, Mic, Monitor, MoreHorizontal, Plus, Settings, Volume2, VolumeX, X,
} from "lucide-react";
import { api } from "../../api/client";
import { useVoiceListener } from "../../lib/useVoiceListener";
import { useOrbLevel } from "../../lib/useOrbLevel";
import { VOICE_LANGS, VOICE_NAMES, cleanForSpeech, loadVoicePrefs, saveVoicePrefs, speakText } from "../../lib/voice";

const IMAGE_PROMPT = "What is in this image? Describe it and tell me what it is.";

const ERRORS = {
  unsupported: "Voice input isn't supported in this browser. Try Chrome, Edge or Safari.",
  denied: "Microphone access is blocked. Allow it in your browser's site settings, then tap the mic.",
  "no-mic": "No microphone was found. Plug one in or check your device settings, then tap the mic.",
  network: "Speech recognition couldn't connect. Check your internet, then tap the mic to try again.",
};

function rowIcon(title = "") {
  if (/code|python|js|javascript|react|bug|api|script|sql|html|css|app/i.test(title)) return Code2;
  if (/design|ui|ux|landing|website|logo|layout|portfolio/i.test(title)) return Monitor;
  return HelpCircle;
}

export default function VoiceChat({
  open, onClose, onSend, onNewChat, onOpenHistory, onOpenConversation, userName = "", recent = [],
}) {
  const [screen, setScreen] = useState("home"); // home | speak
  const [phase, setPhase] = useState("idle"); // idle | listening | thinking | speaking | error
  const [prefs, setPrefs] = useState(loadVoicePrefs);
  const [popOpen, setPopOpen] = useState(false);
  const [turns, setTurns] = useState([]); // [{ id, role: "user" | "assistant", text }]
  const [banner, setBanner] = useState(""); // "" | "limit"
  const turnsRef = useRef([]);
  const stickRef = useRef(true); // keep the newest message in view only while the person has not scrolled up

  const orbRef = useRef(null);
  const liveRef = useRef(null);
  const fileRef = useRef(null);
  const listenerRef = useRef(null);
  const activeRef = useRef(false);
  const screenRef = useRef("home");
  const phaseRef = useRef("idle");
  const prefsRef = useRef(prefs);
  const cancelSpeakRef = useRef(null);
  const guardRef = useRef(null);
  prefsRef.current = prefs;

  const changePhase = (p) => { phaseRef.current = p; setPhase(p); };
  const changeScreen = (s) => { screenRef.current = s; setScreen(s); };

  const stopSpeaking = () => {
    cancelSpeakRef.current?.();
    cancelSpeakRef.current = null;
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  };

  // After the reply has been spoken, go back to listening so the conversation stays hands-free.
  const resumeListening = () => {
    if (!activeRef.current || screenRef.current !== "speak") return;
    changePhase("listening");
    setTimeout(() => {
      if (activeRef.current && screenRef.current === "speak" && phaseRef.current === "listening") listenerRef.current?.start();
    }, 350);
  };

  const addTurn = (role, text) => {
    const next = [...turnsRef.current, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role, text }];
    turnsRef.current = next;
    setTurns(next);
  };

  // Plays the voice returned by Vortyx Pulse; falls back to the browser voice when no audio came back.
  const playReply = (text, audio, onEnd) => {
    if (audio?.base64) {
      try {
        const el = new Audio(`data:${audio.mime_type || "audio/wav"};base64,${audio.base64}`);
        let finished = false;
        const end = () => { if (finished) return; finished = true; cancelSpeakRef.current = null; onEnd(); };
        el.onended = end;
        el.onerror = end;
        cancelSpeakRef.current = () => { finished = true; try { el.pause(); } catch { /* ignore */ } };
        el.play().catch(end);
        return;
      } catch { /* fall through to the browser voice */ }
    }
    cancelSpeakRef.current = speakText(cleanForSpeech(text), {
      lang: prefsRef.current.lang,
      onEnd: () => { cancelSpeakRef.current = null; onEnd(); },
    });
  };

  const handleUtterance = (spoken) => {
    if (!activeRef.current || screenRef.current !== "speak") return;
    const said = String(spoken || "").trim();
    if (!said) return;
    changePhase("thinking");
    stickRef.current = true;
    const history = turnsRef.current.slice(-6).map((t) => ({ role: t.role, content: t.text }));
    addTurn("user", said);
    api.functions.invoke("voiceConverse", { input: said, messages: history, voice: prefsRef.current.voice, speed: prefsRef.current.speed })
      .then(({ data }) => {
        if (!activeRef.current || screenRef.current !== "speak") return;
        const reply = String(data?.output || "").trim();
        if (!reply) { addTurn("assistant", "I couldn't get a response. Tap the mic to try again."); changePhase("idle"); return; }
        addTurn("assistant", reply);
        if (prefsRef.current.readAloud) {
          changePhase("speaking");
          playReply(reply, data.audio, resumeListening);
        } else resumeListening();
      })
      .catch((err) => {
        if (!activeRef.current) return;
        changePhase("idle");
        if (err?.status === 429) setBanner("limit");
        else addTurn("assistant", err?.status === 503 ? "Voice is not connected yet. The site owner needs to add the voice key." : "Sorry, something went wrong. Tap the mic to try again.");
      });
  };

  const listener = useVoiceListener({
    lang: prefs.lang,
    autoSend: prefs.autoSend,
    silenceMs: 1700,
    onUtterance: handleUtterance,
  });
  listenerRef.current = listener;

  useOrbLevel(orbRef, { phase: screen === "speak" ? phase : "off", heard: listener.heard });

  // Open / close housekeeping.
  useEffect(() => {
    if (!open) return undefined;
    activeRef.current = true;
    changeScreen("home");
    changePhase("idle");
    setPopOpen(false);
    setBanner("");
    turnsRef.current = [];
    setTurns([]);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      activeRef.current = false;
      document.body.style.overflow = prevOverflow;
      clearTimeout(guardRef.current);
      listenerRef.current?.stop();
      stopSpeaking();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Real recognition problems switch the screen to its error state.
  useEffect(() => {
    if (listener.error && screenRef.current === "speak") changePhase("error");
  }, [listener.error]);

  // Keep the newest message in view, but never fight the person while they scroll up to read.
  useEffect(() => {
    const el = liveRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [listener.text, turns, phase]);

  const onLiveScroll = (e) => {
    const el = e.currentTarget;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const backToHome = () => {
    clearTimeout(guardRef.current);
    listener.stop();
    stopSpeaking();
    changePhase("idle");
    setBanner("");
    changeScreen("home");
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (popOpen) setPopOpen(false);
      else if (screenRef.current === "speak") backToHome();
      else onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, popOpen, onClose]);

  const startSpeaking = () => {
    changeScreen("speak");
    setBanner("");
    stickRef.current = true;
    setPopOpen(false);
    if (!listener.supported) { changePhase("error"); return; }
    changePhase("listening");
    listener.start();
  };

  const onMic = () => {
    if (phase === "thinking") return;
    if (phase === "speaking") {
      stopSpeaking();
      changePhase("listening");
      listener.start();
      return;
    }
    if (phase === "listening") {
      if (listener.text.final || listener.text.interim) listener.commit();
      else { listener.stop(); changePhase("idle"); }
      return;
    }
    listener.clearError();
    changePhase("listening");
    listener.start();
  };

  const updatePrefs = (patch) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveVoicePrefs(next);
    // A new language applies from the next session, so restart the one that is running.
    if (patch.lang && screenRef.current === "speak" && phaseRef.current === "listening") {
      prefsRef.current = next;
      setTimeout(() => listenerRef.current?.start(), 0);
    }
  };

  const langOptions = useMemo(() => {
    const has = VOICE_LANGS.some(([code]) => code.toLowerCase() === prefs.lang.toLowerCase());
    return has ? VOICE_LANGS : [[prefs.lang, `Device language (${prefs.lang})`], ...VOICE_LANGS];
  }, [prefs.lang]);

  const onPickImage = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onClose?.();
    Promise.resolve(onSend?.(IMAGE_PROMPT, { files: [file] })).catch(() => {});
  };

  if (!open) return null;

  const first = String(userName || "").trim().split(/\s+/)[0];
  const heardNow = listener.text;
  const hasHeard = Boolean(heardNow.final || heardNow.interim);
  const listeningNow = phase === "listening";

  const settings = popOpen && (
    <>
      <div className="xv-scrim" onClick={() => setPopOpen(false)} />
      <div className="xv-pop" role="dialog" aria-label="Voice settings">
        <h3>Voice settings</h3>
        <label className="xv-field">
          <span>Language</span>
          <select className="xv-select" value={prefs.lang} onChange={(e) => updatePrefs({ lang: e.target.value })} aria-label="Speech language">
            {langOptions.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        <label className="xv-field">
          <span>Voice<small>Some voices need a paid Vortyx plan</small></span>
          <select className="xv-select" value={prefs.voice} onChange={(e) => updatePrefs({ voice: e.target.value })} aria-label="Reply voice">
            {VOICE_NAMES.map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}
          </select>
        </label>
        <label className="xv-field">
          <span>Speaking speed</span>
          <select className="xv-select" value={prefs.speed} onChange={(e) => updatePrefs({ speed: e.target.value })} aria-label="Reply speed">
            {["slow", "medium", "fast"].map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}
          </select>
        </label>
        <div className="xv-field">
          <span>Send when I stop talking<small>Off: tap the mic to send</small></span>
          <button type="button" role="switch" aria-checked={prefs.autoSend} aria-label="Send when I stop talking" className="xv-btn xv-switch" onClick={() => updatePrefs({ autoSend: !prefs.autoSend })} />
        </div>
        <div className="xv-field">
          <span>Read replies aloud</span>
          <button type="button" role="switch" aria-checked={prefs.readAloud} aria-label="Read replies aloud" className="xv-btn xv-switch" onClick={() => updatePrefs({ readAloud: !prefs.readAloud })} />
        </div>
      </div>
    </>
  );

  return (
    <div className="xv-root" role="dialog" aria-modal="true" aria-label="Xyron voice">
      <div className="xv-panel">

        {screen === "home" ? (
          <div className="xv-screen" key="home">
            <div className="xv-top">
              <button type="button" className="xv-btn xv-circle" onClick={onClose} aria-label="Close voice" title="Back to chat" autoFocus><ChevronLeft size={20} /></button>
              <button type="button" className="xv-btn xv-circle" onClick={() => setPopOpen((o) => !o)} aria-label="Voice settings" title="Voice settings" aria-expanded={popOpen}><Hexagon size={18} /></button>
            </div>

            <p className="xv-hello">{first ? `Hi, ${first}.` : "Hi there."}</p>
            <h2 className="xv-ask">How can I assist you today?</h2>

            <div className="xv-cards">
              <div className="xv-card xv-card-big">
                <div className="xv-card-head">
                  <span className="xv-chip"><AudioLines size={15} /></span>
                  <button type="button" className="xv-btn xv-dots" onClick={() => setPopOpen(true)} aria-label="Voice settings"><MoreHorizontal size={16} /></button>
                </div>
                <div>
                  <p className="xv-card-title">Let&apos;s find anything with your voice</p>
                  <button type="button" className="xv-btn xv-start xv-red" onClick={startSpeaking}>Start Speaking</button>
                </div>
              </div>

              <div className="xv-card">
                <div className="xv-card-head">
                  <span className="xv-chip"><MessageSquare size={14} /></span>
                  <span className="xv-dots" aria-hidden="true"><MoreHorizontal size={16} /></span>
                </div>
                <div className="xv-card-row">
                  <span className="xv-card-label">Start New<br />Chat</span>
                  <button type="button" className="xv-btn xv-go xv-red" onClick={() => { onClose?.(); onNewChat?.(); }} aria-label="Start new chat"><ArrowUpRight size={15} /></button>
                </div>
              </div>

              <div className="xv-card">
                <div className="xv-card-head">
                  <span className="xv-chip"><ImageIcon size={14} /></span>
                  <span className="xv-dots" aria-hidden="true"><MoreHorizontal size={16} /></span>
                </div>
                <div className="xv-card-row">
                  <span className="xv-card-label">Search by<br />image</span>
                  <button type="button" className="xv-btn xv-go xv-red" onClick={() => fileRef.current?.click()} aria-label="Search by image"><ArrowUpRight size={15} /></button>
                </div>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickImage} />

            <div className="xv-recent-head">
              <span>Recently Search</span>
              <button type="button" className="xv-btn" onClick={() => { onClose?.(); onOpenHistory?.(); }}>See All</button>
            </div>
            <div className="xv-list">
              {recent.length === 0 ? (
                <div className="xv-empty">Your recent chats will show up here.</div>
              ) : recent.map((c) => {
                const Icon = rowIcon(c.title);
                return (
                  <button key={c.id} type="button" className="xv-btn xv-row" onClick={() => { onClose?.(); onOpenConversation?.(c.id); }}>
                    <span className="xv-row-ico"><Icon size={15} /></span>
                    <span className="xv-row-t">{c.title}</span>
                  </button>
                );
              })}
            </div>
            {settings}
          </div>
        ) : (
          <div className="xv-screen xv-talk" key="speak">
            <div className="xv-top">
              <button type="button" className="xv-btn xv-circle" onClick={backToHome} aria-label="Back" title="Back" autoFocus><ChevronLeft size={20} /></button>
              <span className="xv-title">{phase === "listening" ? "Listening…" : phase === "thinking" ? "Thinking…" : phase === "speaking" ? "Speaking…" : ""}</span>
              <button type="button" className="xv-btn xv-circle" onClick={() => setPopOpen((o) => !o)} aria-label="Voice settings" title="Voice settings" aria-expanded={popOpen}><Settings size={18} /></button>
            </div>

            {banner === "limit" && (
              <div className="xv-banner" role="alert">
                <AlertTriangle size={20} />
                <div className="xv-banner-t"><b>Limit reached</b><span>Exit voice mode and try again later.</span></div>
                <button type="button" className="xv-btn xv-banner-x" onClick={() => setBanner("")} aria-label="Dismiss"><X size={20} /></button>
              </div>
            )}

            <div className="xv-chat" ref={liveRef} onScroll={onLiveScroll}>
              {turns.length === 0 && !hasHeard && phase !== "thinking" && (
                <p className="xv-empty-talk">{phase === "error" ? (ERRORS[listener.error] || "Something went wrong. Tap the mic to try again.") : "Tap the mic and start talking. I'll answer out loud."}</p>
              )}
              {turns.map((t) => (
                <div key={t.id} className={`xv-msg ${t.role === "user" ? "is-user" : "is-ai"}`}>{t.role === "user" ? t.text : cleanForSpeech(t.text, 4000)}</div>
              ))}
              {listeningNow && hasHeard && (
                <div className="xv-msg is-user is-live"><span>{heardNow.final}</span>{heardNow.final && heardNow.interim ? " " : ""}<span className="xv-dim">{heardNow.interim}</span></div>
              )}
              {phase === "thinking" && <div className="xv-msg is-ai xv-typing" aria-label="Thinking"><i /><i /><i /></div>}
              {phase === "error" && turns.length > 0 && <p className="xv-empty-talk">{ERRORS[listener.error] || "Something went wrong. Tap the mic to try again."}</p>}
            </div>

            <div className="xv-bar">
              <button type="button" className="xv-btn xv-pill-btn" onClick={() => { stopSpeaking(); turnsRef.current = []; setTurns([]); setBanner(""); changePhase("idle"); }} aria-label="Start a fresh voice conversation" title="New conversation"><Plus size={22} /></button>
              <span className="xv-model">Vortyx</span>
              <button type="button" className={`xv-btn xv-mic ${listeningNow ? "is-live" : "is-off"}`} ref={orbRef} onClick={onMic} aria-label={listeningNow ? (hasHeard ? "Send now" : "Stop listening") : phase === "speaking" ? "Interrupt and speak" : "Start listening"} disabled={phase === "thinking"}>
                <span className="xv-mic-ring" /><span className="xv-mic-ring b" /><span className="xv-mic-ring c" />
                <Mic size={26} />
              </button>
              <button type="button" className="xv-btn xv-pill-btn" onClick={() => { const next = !prefs.readAloud; updatePrefs({ readAloud: next }); if (!next) { stopSpeaking(); if (phaseRef.current === "speaking") resumeListening(); } }} aria-pressed={prefs.readAloud} aria-label={prefs.readAloud ? "Mute voice replies" : "Turn voice replies on"} title="Voice replies">{prefs.readAloud ? <Volume2 size={22} /> : <VolumeX size={22} />}</button>
              <button type="button" className="xv-btn xv-pill-btn is-end" onClick={onClose} aria-label="End voice chat" title="End"><X size={22} /></button>
            </div>
            {settings}
          </div>
        )}
      </div>
    </div>
  );
}
