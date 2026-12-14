"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { HandoverSheet, type Needs } from "@/components/vendor/Sheets";
import { api, ApiError } from "@/lib/client";
import type { VendorOrder } from "@/lib/views";

interface Found {
  order: VendorOrder;
  needs: Needs;
  token?: string;
}

declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
  }
}

export function ScanClient() {
  const toast = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const [camOn, setCamOn] = useState(false);
  const [camErr, setCamErr] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const paused = useRef(false);

  async function lookup(body: { receiptUrl?: string; code?: string }) {
    setErr("");
    paused.current = true;
    try {
      setFound(await api<Found>("/api/vendor/lookup", body));
    } catch (e) {
      if (e instanceof ApiError && e.code === "unauthorized") location.href = "/v/login";
      setErr(e instanceof ApiError ? e.message : "No connection.");
      setTimeout(() => (paused.current = false), 1500);
    }
  }

  useEffect(() => {
    if (!camOn) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;

    const loop = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && !paused.current) {
        let text: string | null = null;
        try {
          if (detector) text = (await detector.detect(v))[0]?.rawValue ?? null;
          else {
            canvas.width = Math.min(640, v.videoWidth);
            canvas.height = Math.round((canvas.width / v.videoWidth) * v.videoHeight);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? null;
          }
        } catch {}
        if (text) {
          navigator.vibrate?.(80);
          void lookup({ receiptUrl: text });
        }
      }
      timer = window.setTimeout(loop, 200);
    };

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        loop();
      })
      .catch(() => setCamErr("Camera blocked. Allow camera access, or type the code below."));
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camOn]);

  return (
    <div className="two-col">
      <div>
        {camOn ? (
          <div className="scanbox">
            <video ref={video} playsInline muted />
            <div className="frame" />
          </div>
        ) : (
          <button className="scanbox" style={{ display: "grid", placeItems: "center" }} onClick={() => setCamOn(true)}>
            <span style={{ display: "grid", gap: 12, justifyItems: "center" }}>
              <span className="iconbtn lime" style={{ width: 88, height: 88 }}>
                <Icon name="camera" size={36} />
              </span>
              <b style={{ fontSize: 18 }}>Tap to start the camera</b>
              <span className="muted small">Point it at the customer's receipt QR</span>
            </span>
          </button>
        )}
        {camErr && (
          <p className="err" style={{ marginTop: 12 }}>
            {camErr}
          </p>
        )}
      </div>

      <div className="card" style={{ padding: 20 }}>
        <b className="h2">No receipt?</b>
        <p className="muted" style={{ marginTop: 4 }}>
          Type the pickup code (A042) or the reference number. You'll be asked for the last 4 phone digits or the name before handing over.
        </p>
        <form
          className="row"
          style={{ marginTop: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void lookup({ code });
          }}
        >
          <input
            className="field grow"
            style={{ fontSize: 24, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}
            placeholder="A042"
            value={code}
            maxLength={24}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            aria-label="Pickup code or reference"
          />
          <button className="btn btn-lime" type="submit">
            Find
          </button>
        </form>
        {err && (
          <p className="err" style={{ marginTop: 12 }}>
            {err}
          </p>
        )}
      </div>

      {found && (
        <HandoverSheet
          order={found.order}
          needs={found.needs}
          token={found.token}
          onDone={(o) => toast({ text: `${o.dayCode} handed over`, tone: "ok" })}
          onClose={() => {
            setFound(null);
            setCode("");
            paused.current = false;
          }}
        />
      )}
    </div>
  );
}
