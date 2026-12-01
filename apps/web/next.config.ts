import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@audlyo/shared", "@audlyo/livekit", "@audlyo/supabase"],
};

export default nextConfig;
