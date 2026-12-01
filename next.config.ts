import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function computeBmbsAssetVersion(): string {
  try {
    const hash = crypto.createHash("sha256");
    for (const relPath of ["public/bmbs-body.html", "public/bmbs-app.js"]) {
      const fullPath = path.join(process.cwd(), relPath);
      if (fs.existsSync(fullPath)) {
        hash.update(fs.readFileSync(fullPath));
      }
    }
    return hash.digest("hex").slice(0, 12);
  } catch {
    return Date.now().toString(36);
  }
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    NEXT_PUBLIC_BMBS_ASSET_VERSION: computeBmbsAssetVersion(),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
