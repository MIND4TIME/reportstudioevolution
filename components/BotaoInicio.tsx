import Link from "next/link";
import { BRAND } from "@/lib/brand";

/** Botão "Início" — leva à página inicial (seletor). Igual em todas as páginas. */
export default function BotaoInicio() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-medium hover:bg-gray-50 transition whitespace-nowrap"
      style={{ borderColor: BRAND.teal, color: BRAND.teal }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
      </svg>
      Início
    </Link>
  );
}
