import { Roboto } from "next/font/google";
import "./deck.css";

// Roboto, como o relatório antigo — só nesta rota.
const roboto = Roboto({ variable: "--font-roboto", subsets: ["latin"], weight: ["400", "500", "700"] });

export default function RelatorioLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={roboto.variable}>{children}</div>;
}
