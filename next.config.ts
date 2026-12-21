import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `pg` and the PGlite (WASM Postgres) runtime must not be bundled by webpack:
  // they load native/wasm assets at runtime.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
};

export default nextConfig;
