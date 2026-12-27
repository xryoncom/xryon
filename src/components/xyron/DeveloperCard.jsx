import React, { useEffect, useRef, useState } from "react";
import { Send, Camera, RotateCcw, Check, Loader2 } from "lucide-react";
import { useAuth } from "../../lib/AuthContext";
import { isAdminUser } from "../../lib/adminEmails";

// Fallback until the server answers (the server's saved profile always wins).
const FALLBACK = {
  name: "Dave Tech",
  handle: "@F3BAN",
  telegramUrl: "https://t.me/F3BAN",
  channelName: "@xryonai",
  channelUrl: "https://t.me/xryonai",
  avatar: "/team/dave-tech-avatar.png",
};

async function loadProfile() {
  const res = await fetch("/api/dev-profile");
  if (!res.ok) throw new Error("profile unavailable");
  return (await res.json()).profile;
}

async function saveProfile(payload) {
  const res = await fetch("/api/dev-profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Could not save.");
  return data.profile;
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Could not read the picture."));
    r.readAsDataURL(file);
  });
}

// Public profile of the developer. Everyone sees it; only the admin gets the edit panel.
export default function DeveloperCard() {
  const { user } = useAuth();
  const isAdmin = isAdminUser(user);
  const [p, setP] = useState(FALLBACK);
  const [edit, setEdit] = useState({ name: "", handle: "", channelName: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    loadProfile().then((profile) => {
      if (profile) setP(profile);
    }).catch(() => { /* keep the fallback */ });
  }, []);

  useEffect(() => {
    setEdit({
      name: p.name || "",
      handle: (p.handle || "").replace(/^@/, ""),
      channelName: (p.channelName || "").replace(/^@/, ""),
    });
  }, [p.name, p.handle, p.channelName]);

  const run = async (payload, okText) => {
    setBusy(true);
    setMsg("");
    try {
      const profile = await saveProfile(payload);
      setP(profile);
      setMsg(okText);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const pickPicture = async (file) => {
    if (!file) return;
    try {
      const avatar = await readAsDataUrl(file);
      await run({ avatar }, "Picture updated.");
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center">
      <img
        src={p.avatar}
        alt={p.name}
        className="h-40 w-40 rounded-full object-cover ring-2 ring-white/10"
      />
      <p className="font-display text-2xl tracking-tight text-white">{p.name}</p>
      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-sm text-emerald-300">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        Online
      </span>

      <a
        href={p.telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-lg font-semibold text-black transition-opacity hover:opacity-90"
      >
        <Send className="h-5 w-5" />
        Message
      </a>
      <p className="text-sm text-neutral-400">
        Message the developer <span className="font-medium text-white">{p.handle}</span>
      </p>

      <div className="mt-2 w-full border-t border-white/10 pt-4">
        <p className="text-xs uppercase tracking-wider text-neutral-500">Developer channel</p>
        <a
          href={p.channelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-base text-violet-300 hover:text-violet-200"
        >
          {p.channelName}
        </a>
      </div>

      {isAdmin && (
        <div className="mt-2 w-full space-y-3 border-t border-white/10 pt-4 text-left">
          <p className="text-xs uppercase tracking-wider text-neutral-500">Admin: edit profile</p>
          <label className="block text-sm text-neutral-300">
            Name
            <input
              value={edit.name}
              maxLength={40}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="block text-sm text-neutral-300">
            Telegram username (without @)
            <input
              value={edit.handle}
              maxLength={32}
              onChange={(e) => setEdit({ ...edit, handle: e.target.value })}
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-violet-400"
            />
          </label>
          <label className="block text-sm text-neutral-300">
            Channel username (without @)
            <input
              value={edit.channelName}
              maxLength={32}
              onChange={(e) => setEdit({ ...edit, channelName: e.target.value })}
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-violet-400"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => run({ name: edit.name, handle: edit.handle, channelName: edit.channelName }, "Profile saved.")}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 py-2.5 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Save profile
          </button>

          <div className="flex gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { pickPicture(e.target.files?.[0]); e.target.value = ""; }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 py-2.5 text-sm text-neutral-200 hover:bg-white/5 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              Change picture
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run({ reset: true }, "Picture reset to default.")}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-sm text-neutral-200 hover:bg-white/5 disabled:opacity-60"
              title="Reset to the default picture and name"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
          {msg && <p className="text-center text-xs text-neutral-400">{msg}</p>}
        </div>
      )}
    </div>
  );
}
