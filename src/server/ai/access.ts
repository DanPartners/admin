import "server-only";
import { API_URL } from "@/lib/api";
import { cloudFor } from "./cloud";
import type { Access } from "./http";
import { ADAPTERS } from "./providers";

/** The real cloud and the real providers. The only file that reads the server's secret. */
export const access: Access = {
  cloudFor: (token, signal) => cloudFor({ url: API_URL, token, secret: process.env.ADMIN_SERVER_SECRET, signal }),
  adapterFor: (provider) => ADAPTERS[provider],
};
