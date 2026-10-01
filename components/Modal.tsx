"use client";

// Modal/pop-up canónico M4T. Overlay com blur, fecha por Esc/clique-fora/✕, bloqueia scroll.
// TODOS os pop-ups do projeto usam este componente — não reimplementar overlays à mão.

import { useEffect, type ReactNode } from "react";

const WIDTHS = { sm: "w-80", md: "w-96", lg: "w-[32rem]" } as const;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  size?: keyof typeof WIDTHS; // default "md"
  children: ReactNode;
  footer?: ReactNode; // ex: <><CancelBtn/><ConfirmBtn/></>
}

export default function Modal({ open, onClose, title, size = "md", children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.3)", backdropFilter: "blur(4px)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`bg-white rounded-2xl p-6 shadow-2xl border border-gray-100 ${WIDTHS[size]} max-h-[90vh] overflow-y-auto`}>
        {title && (
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-gray-800">{title}</h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition text-lg leading-none">✕</button>
          </div>
        )}
        {children}
        {footer && <div className="flex gap-2 mt-5">{footer}</div>}
      </div>
    </div>
  );
}
