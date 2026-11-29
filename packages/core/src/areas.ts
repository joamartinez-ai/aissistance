/** The six built-in areas every user starts with. Slugs are stable API identifiers. */
export const DEFAULT_AREAS = [
  { slug: "health", icon: "heart-pulse", order: 1 },
  { slug: "paperwork", icon: "file-text", order: 2 },
  { slug: "finance", icon: "wallet", order: 3 },
  { slug: "home", icon: "home", order: 4 },
  { slug: "vehicles", icon: "car", order: 5 },
  { slug: "pets", icon: "paw-print", order: 6 },
] as const;

export type AreaSlug = (typeof DEFAULT_AREAS)[number]["slug"];

export const AREA_SLUGS = DEFAULT_AREAS.map((a) => a.slug) as [AreaSlug, ...AreaSlug[]];
