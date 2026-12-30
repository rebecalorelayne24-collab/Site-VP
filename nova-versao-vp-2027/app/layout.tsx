import type { Metadata } from "next";
import "./globals.css";
import "./finance-layout.css";
import ModuleGuide from "@/components/guide/module-guide";

export const metadata: Metadata = {
  title: "Vice-Presidência | Farmácia Jr.",
  description: "Sistema de Gestão da Vice-Presidência da Farmácia Jr. Consultoria UFMG.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}<ModuleGuide /></body>
    </html>
  );
}
