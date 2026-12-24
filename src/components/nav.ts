import type { StarlightRouteData } from "@astrojs/starlight/route-data";

type SidebarEntry = StarlightRouteData["sidebar"][number];
export type SidebarLink = Extract<SidebarEntry, { type: "link" }>;

export interface NavGroup {
  label: string;
  links: SidebarLink[];
  isCurrent: boolean;
}

/** The docs sidebar is one level deep, so every entry is a group of links. */
export function navGroups(sidebar: SidebarEntry[]): NavGroup[] {
  return sidebar.flatMap((entry) => {
    if (entry.type !== "group") {
      return [];
    }

    const links = entry.entries.filter((item) => item.type === "link");

    return [
      {
        label: entry.label,
        links,
        isCurrent: links.some(({ isCurrent }) => isCurrent),
      },
    ];
  });
}

export function currentGroupIndex(sidebar: SidebarEntry[]): number {
  return Math.max(
    0,
    navGroups(sidebar).findIndex(({ isCurrent }) => isCurrent),
  );
}

/** Every sidebar group is a line, so a page's line follows from its link. */
export function lineOf(
  sidebar: StarlightRouteData["sidebar"],
  href: string,
): number {
  return Math.max(
    0,
    navGroups(sidebar).findIndex(({ links }) =>
      links.some((link) => link.href === href),
    ),
  );
}
