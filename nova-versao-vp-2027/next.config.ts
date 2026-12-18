import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Mantém o PDF.js externo ao bundle do Next.
  serverExternalPackages: ["pdfjs-dist"],
  // O worker é carregado dinamicamente pelo PDF.js em runtime. Incluí-lo
  // explicitamente no tracing garante que a Vercel o leve para a Function.
  outputFileTracingIncludes: {
    "/api/gestao-financeira/extratos": [
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
};

export default nextConfig;
