import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // PDF.js usa importação dinâmica do worker em runtime. Mantê-lo externo
  // evita que o bundler do Next tente resolver pdf.worker.mjs como chunk.
  serverExternalPackages: ["pdfjs-dist"],
};

export default nextConfig;
