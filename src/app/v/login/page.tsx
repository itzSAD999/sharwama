"use client";

// Shown on the hosted demo (Vercel sets NEXT_PUBLIC_VERCEL_ENV) or when set by hand. Remove for the real trial.
const DEMO_PIN = process.env.NEXT_PUBLIC_DEMO_PIN || (process.env.NEXT_PUBLIC_VERCEL_ENV ? "0000" : "");

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { api, ApiError } from "@/lib/client";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [slug, setSlug] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlug(params.get("slug") ?? localStorage.getItem("sv_vendor_slug") ?? "demo");
  }, [params]);

  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    setBusy(true);
    api("/api/vendor/login", { slug, pin })
      .then(() => {
        localStorage.setItem("sv_vendor_slug", slug);
        router.replace("/v");
      })
      .catch((e) => {
        setErr(e instanceof ApiError ? e.message : "No connection.");
        setShake(true);
        setTimeout(() => setShake(false), 400);
        setPin("");
        setBusy(false);
      });
  }, [pin, slug, busy, router]);

  const press = (k: string) => {
    setErr("");
    if (k === "⌫") setPin((p) => p.slice(0, -1));
    else if (pin.length < 4) setPin((p) => p + k);
  };

  return (
    <main className="login">
      <div className="login-box">
      <Logo dark size={56} sub="Staff" />
      <h1 className="h1" style={{ marginTop: 24 }}>
        Enter your PIN
      </h1>
      <p className="muted">
        Stand: <b style={{ color: "#fff" }}>{slug}</b>
      </p>
      {DEMO_PIN && (
        <p className="demo-pin">
          Demo PIN: <b>{DEMO_PIN}</b>
        </p>
      )}
      <div className={`pindots ${shake ? "shake" : ""}`}>
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={i < pin.length ? "on" : ""} />
        ))}
      </div>
      <p style={{ minHeight: 24, marginTop: 14, color: "#ff9b9e", fontWeight: 600 }}>{err}</p>
      <div className="pinpad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k, i) =>
          k ? (
            <button key={i} onClick={() => press(k)} disabled={busy} aria-label={k === "⌫" ? "Delete" : k}>
              {k}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <a href="/" className="link" style={{ color: "var(--d-muted)", marginTop: 16 }}>
        Back to the menu
      </a>
      </div>
    </main>
  );
}
