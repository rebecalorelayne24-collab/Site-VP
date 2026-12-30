import type { Metadata } from "next";
import "./globals.css";
import "./finance-layout.css";
import ModuleGuide from "@/components/guide/module-guide";
import GlobalModuleNav from "@/components/layout/global-module-nav";
import { getCurrentAccess, type CurrentAccess } from "@/lib/auth/permissions";

export const metadata: Metadata = {
  title: "Vice-Presidência | Farmácia Jr.",
  description: "Sistema de Gestão da Vice-Presidência da Farmácia Jr. Consultoria UFMG.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let access: CurrentAccess | null = null;
  try {
    access = await getCurrentAccess();
  } catch {
    access = null;
  }

  return (
    <html lang="pt-BR">
      <body><GlobalModuleNav access={access} />{children}<ModuleGuide /></body>
    </html>
  );
}
