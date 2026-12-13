export interface SdkDefinition {
  id: "php" | "go" | "rust" | "node";
  label: string;
  sidebarLabel: string;
  prefix: string | null;
  entryHref: string;
  status: "available" | "soon" | "planned" | "maybe";
}

export const SDKS: readonly SdkDefinition[] = [
  {
    id: "php",
    label: "Laravel PHP",
    sidebarLabel: "Laravel PHP",
    prefix: null,
    entryHref: "/installation-and-configuration/",
    status: "available",
  },
  {
    id: "go",
    label: "Laravel Go",
    sidebarLabel: "Laravel Go",
    prefix: "/go",
    entryHref: "/go/",
    status: "planned",
  },
  {
    id: "rust",
    label: "Laravel Rust",
    sidebarLabel: "Laravel Rust",
    prefix: "/rust",
    entryHref: "/rust/",
    status: "maybe",
  },
  {
    id: "node",
    label: "Node.js",
    sidebarLabel: "Node.js",
    prefix: "/node",
    entryHref: "/node/",
    status: "soon",
  },
];

export function getActiveSdk(pathname: string): SdkDefinition {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  for (const sdk of SDKS) {
    if (
      sdk.prefix !== null &&
      (normalized === sdk.prefix || normalized.startsWith(`${sdk.prefix}/`))
    ) {
      return sdk;
    }
  }

  return SDKS[0]!;
}
