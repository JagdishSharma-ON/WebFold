import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The live preview is served through a proxy host (e.g. *.e2b.app), so the
  // dev server must accept asset requests that carry that host/origin.
  allowedDevOrigins: ["*.e2b.app", "*.vercel.app", "*.ngrok-free.app"],
  // `pg` and the PGlite (WASM Postgres) runtime must not be bundled by webpack:
  // they load native/wasm assets at runtime.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  images: { unoptimized: true },
};

export default nextConfig;
