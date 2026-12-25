"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A full-screen camera inside the app: it opens straight to the back camera, with a shutter
 * and a gallery button. It stays in the page, unlike the phone's camera app, which Android
 * often uses as a moment to unload the page (and the photo with it).
 * If the camera can't be opened (no permission, no camera), it offers the gallery and the
 * phone's own camera app instead.
 */
export function CameraSheet({ onPhoto, onClose }: { onPhoto: (file: File) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<"starting" | "live" | "failed">(() =>
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function" ? "starting" : "failed",
  );

  useEffect(() => {
    let cancelled = false;
    if (typeof navigator.mediaDevices?.getUserMedia !== "function") return;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => {});
        }
        setState("live");
      })
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  function shoot() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => blob && onPhoto(new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" })),
      "image/jpeg",
      0.9,
    );
  }

  const fileInput = (testId: string, extra: { capture?: "environment" } = {}) => (
    <input
      type="file"
      accept="image/*"
      {...extra}
      className="sr-only"
      data-testid={testId}
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onPhoto(file);
      }}
    />
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-label="Camera" data-testid="camera-sheet">
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {state === "starting" && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/70">Opening the camera…</p>}
        {state === "failed" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="text-sm text-white/80">
              The camera couldn&apos;t open here. Allow camera access for this site, or use the phone&apos;s camera or your gallery.
            </p>
            <label className="cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">
              Open phone camera
              {fileInput("photo-camera", { capture: "environment" })}
            </label>
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-xl"
        >
          ×
        </button>
      </div>
      <div className="flex items-center justify-between px-8 pb-10 pt-6">
        <label className="flex w-16 cursor-pointer flex-col items-center gap-1 text-xs text-white/90">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/40 text-xl">🖼️</span>
          Gallery
          {fileInput("photo-input")}
        </label>
        <button
          type="button"
          onClick={shoot}
          disabled={state !== "live"}
          aria-label="Take photo"
          data-testid="camera-shutter"
          className="h-18 w-18 rounded-full border-4 border-white bg-white/90 transition active:scale-90 disabled:opacity-40"
        />
        <span className="w-16" />
      </div>
    </div>
  );
}
