import React, { useEffect, useState } from "react";

// Types the tagline once under the logo.
const TAGLINE = "Xryon — Ur best AI for ur work";
function Typewriter() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (count >= TAGLINE.length) return;
    const t = setTimeout(() => setCount((n) => n + 1), 70);
    return () => clearTimeout(t);
  }, [count]);
  const done = count >= TAGLINE.length;
  return (
    <p className="mt-3 min-h-[22px] text-center text-[14px] text-neutral-300">
      {TAGLINE.slice(0, count)}
      <span className={`ml-0.5 ${done ? "opacity-0" : "animate-pulse"}`}>|</span>
    </p>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const [step, setStep] = useState("email"); // "email" | "code" | "name"
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [signupToken, setSignupToken] = useState("");
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).get("oauth_error") || "");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [phoneMode, setPhoneMode] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const finish = () => { window.location.href = safeReturnTo(); };

  const handleSendCode = async (e) => {
    e?.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.auth.sendCode(email.trim());
      setOtpCode("");
      setCooldown(RESEND_SECONDS);
      setStep("code");
    } catch (err) {
      setError(err.message || "Could not send the code");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError("");
    try {
      await api.auth.sendCode(email.trim());
      setOtpCode("");
      setCooldown(RESEND_SECONDS);
      toast({ title: "Code sent", description: "Check your email for the new code." });
    } catch (err) {
      setError(err.message || "Failed to resend code");
    }
  };

  const handleContinue = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await api.auth.verifyCode(email.trim(), otpCode);
      if (result.user) return finish(); // existing account: signed in
      setSignupToken(result.signupToken);
      setStep("name");
    } catch (err) {
      setError(err.message || "Invalid verification code");
      setOtpCode("");
    } finally {
      setLoading(false);
    }
  };

  const nameValid = name.trim().length >= 2;
  const canFinish = nameValid && agreed && !loading;

  const handleDone = async (e) => {
    e.preventDefault();
    if (!canFinish) return;
    setError("");
    setLoading(true);
    try {
      await api.auth.completeSignup({ signupToken, name: name.trim(), acceptedTerms: agreed });
      finish();
    } catch (err) {
      setError(err.message || "Could not finish sign-up");
      setLoading(false);
    }
  };

  const errorBox = error && (
    <div className="mb-4 break-words rounded-lg border border-white/25 bg-white/10 p-3 text-sm text-white">{error}</div>
  );

  if (phoneMode) return <PhoneAuth onBack={() => setPhoneMode(false)} />;

  // ---- Step 3: name + terms ----
  if (step === "name") {
    return (
      <AuthLayout title="What's your name?" subtitle="Last step, then you're in">
        {errorBox}
        <form onSubmit={handleDone} className="space-y-5">
          <div className="relative">
            <Input
              id="name"
              autoFocus
              autoComplete="name"
              maxLength={40}
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 rounded-full border-white/15 bg-black pl-5 pr-12 text-white placeholder:text-neutral-500 focus-visible:ring-white/60"
            />
            {nameValid && (
              <span className="absolute right-3 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white" aria-label="Name looks good">
                <Check className="h-4 w-4 text-black" strokeWidth={3} />
              </span>
            )}
          </div>

          <div className="flex items-start gap-2.5">
            <Checkbox
              id="terms"
              checked={agreed}
              onCheckedChange={(v) => setAgreed(v === true)}
              className="mt-0.5 h-[18px] w-[18px] rounded-[5px] border-white/30 bg-black data-[state=checked]:border-white data-[state=checked]:bg-white data-[state=checked]:text-black"
            />
            <label htmlFor="terms" className="cursor-pointer text-xs leading-5 text-neutral-400">
              By signing up you agree to the{" "}
              <Link to="/terms" target="_blank" className="text-white underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
                Terms and Conditions
              </Link>
            </label>
          </div>

          <Button
            type="submit"
            disabled={!canFinish}
            className="h-12 w-full rounded-full bg-white font-medium text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Finishing...</>) : "Done"}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  // ---- Step 2: code ----
  if (step === "code") {
    const codeReady = otpCode.length === 6 && !loading;
    return (
      <AuthLayout
        hideLegal
        title="Check your inbox"
        subtitle={
          <>
            Enter the verification code we just sent to
            <br />
            <span className="break-all text-neutral-300">{email}</span>
          </>
        }
      >
        {errorBox}
        <form onSubmit={(e) => { e.preventDefault(); if (codeReady) handleContinue(); }}>
          {/* pill input with the label sitting in the border (native <legend> notch) */}
          <fieldset className="rounded-full border border-[#7d8cff] px-5 pb-2.5 pt-0 transition focus-within:border-[#9aa6ff]">
            <legend className="ml-1 px-1.5 text-[13px] leading-none text-[#8f9bff]">Code</legend>
            <input
              id="code"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              aria-label="Verification code"
              className="h-9 w-full bg-transparent text-[17px] tracking-[0.18em] text-white caret-white outline-none"
            />
          </fieldset>

          <button
            type="submit"
            disabled={!codeReady}
            className="mt-6 flex h-14 w-full items-center justify-center rounded-full bg-[#f8f8f8] text-base font-medium text-[#1f1f1f] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Checking...</>) : "Continue"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0}
            className="text-[15px] font-semibold text-neutral-100 hover:underline disabled:cursor-not-allowed disabled:font-medium disabled:text-neutral-500 disabled:no-underline"
          >
            {cooldown > 0 ? `Resend email in ${cooldown}s` : "Resend email"}
          </button>
          <div className="mt-2">
            <button type="button" onClick={() => { setStep("email"); setError(""); }} className="text-xs text-neutral-500 hover:text-neutral-300 hover:underline">
              Use a different email
            </button>
          </div>
        </div>

        <p className="mt-9 text-center text-[15px] text-neutral-300">
          <Link to="/terms" className="underline underline-offset-2 hover:text-white">Terms of Use</Link>
          <span className="mx-3 text-neutral-500">|</span>
          <Link to="/privacy" className="underline underline-offset-2 hover:text-white">Privacy Policy</Link>
        </p>
      </AuthLayout>
    );
  }

  // ---- Step 1: simple sign-up card (Google, X, Apple, GitHub, email) ----
  const returnQs = safeReturnTo() !== "/" ? "?returnTo=" + encodeURIComponent(safeReturnTo()) : "";
  const socialBtn = "flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-white/15 bg-[#161616] text-[14px] font-medium text-white transition hover:bg-[#222]";
  const emailValid = /^\S+@\S+\.\S+$/.test(email.trim());
  return (
    <div className="grid min-h-screen place-items-center bg-black px-4 py-8 text-white">
      <div className="relative w-full max-w-[330px] rounded-[22px] border border-white/10 bg-[#0d0d0d] px-5 pb-5 pt-7 shadow-2xl">
        {/* Santa hat, left side */}
        <svg viewBox="0 0 64 64" className="absolute -left-3 -top-4 h-14 w-14 -rotate-12 drop-shadow-lg" aria-hidden="true">
          <path d="M12 46 C18 18, 38 6, 56 14 C48 22, 46 34, 52 46 Z" fill="#d7262e" />
          <path d="M8 44 Q32 36 56 44 L56 52 Q32 46 8 52 Z" fill="#f4f4f4" />
          <circle cx="56" cy="14" r="5" fill="#f4f4f4" />
        </svg>

        <button type="button" onClick={() => navigate("/")} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border border-sky-400/60 text-white hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>

        <h1 className="mt-2 text-center text-[20px] font-semibold">Create your account</h1>

        <div className="mt-6 space-y-2.5">
          <button type="button" onClick={() => api.auth.loginWithProvider("google", safeReturnTo())} className={socialBtn}>
            <GoogleIcon className="h-4 w-4" /> Continue with Google
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center">
          <Logo size={44} className="text-white" />
          <Typewriter />
        </div>

        <div className="my-5 flex items-center gap-3 text-[13px] text-neutral-400">
          <span className="h-px flex-1 bg-white/15" />or<span className="h-px flex-1 bg-white/15" />
        </div>

        {errorBox}
        <form onSubmit={handleSendCode}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 w-full rounded-full border border-white/15 bg-[#161616] px-5 text-[14px] text-white outline-none placeholder:text-neutral-500 focus:border-white/50"
          />
          <button
            type="submit"
            disabled={!emailValid || loading}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-[#5f5f5a] text-[15px] font-medium text-white transition hover:bg-[#6d6d67] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending code...</>) : "Continue"}
          </button>
        </form>

        <p className="mt-5 text-center text-[13px] text-neutral-400">
          Already have an account? <Link to={"/login" + returnQs} className="text-white underline">Log in</Link>
        </p>
        <p className="mt-4 text-center text-[11px] leading-4 text-neutral-500">
          By continuing, you agree to the Xyron <Link to="/terms" className="underline">Terms of Service</Link>, <Link to="/privacy" className="underline">Privacy Policy</Link>, and <Link to="/privacy" className="underline">Cookie Policy</Link>.
        </p>
      </div>
    </div>
  );
}
