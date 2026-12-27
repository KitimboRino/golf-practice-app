import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// The landing page is the public face; the app itself (/) is a local-first tool.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/tour` }, { url: `${SITE_URL}/` }];
}
