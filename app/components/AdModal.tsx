"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

/** Centered popup: closes only with the blue X or Esc (clicking outside does nothing); the page behind does not scroll. */
export default function AdModal({ onClose, children, wide = false, compact = false, z = "z-50" }: { onClose: () => void; children: React.ReactNode; wide?: boolean; compact?: boolean; z?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);
  // Rendered straight into <body> so no page container can clip it or leave an undimmed strip at the edges.
  return createPortal(
    <div className={`fixed left-0 top-0 h-[100dvh] w-screen ${z} flex items-center justify-center bg-black/50 p-4`}>
      <div role="dialog" aria-modal="true" className={`relative max-h-[90vh] w-full overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl ${wide ? "max-w-[56rem]" : compact ? "max-w-[46rem]" : "max-w-[40rem]"}`}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-6 top-5 z-20 flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#6b21a8] to-[#7c3aed] text-white hover:opacity-90">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}
