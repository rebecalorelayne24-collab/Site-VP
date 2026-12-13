import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vice-Presidência | Farmácia Jr.",
  description: "Sistema de Gestão da Vice-Presidência da Farmácia Jr. Consultoria UFMG.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
