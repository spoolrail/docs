import {
  defineRouteMiddleware,
  type StarlightRouteData,
} from "@astrojs/starlight/route-data";

import { getActiveSdk } from "./sdks";

type SidebarEntry = StarlightRouteData["sidebar"][number];
type SidebarLink = Extract<SidebarEntry, { type: "link" }>;

function flattenLinks(entries: SidebarEntry[]): SidebarLink[] {
  return entries.flatMap((entry) =>
    entry.type === "group" ? flattenLinks(entry.entries) : [entry],
  );
}

export const onRequest = defineRouteMiddleware((context) => {
  const { starlightRoute } = context.locals;
  const activeSdk = getActiveSdk(context.url.pathname);

  const activeGroup = starlightRoute.sidebar.find(
    (entry) => entry.type === "group" && entry.label === activeSdk.sidebarLabel,
  );

  if (!activeGroup || activeGroup.type !== "group") {
    return;
  }

  starlightRoute.sidebar = activeGroup.entries;

  const ownLinks = flattenLinks(activeGroup.entries).filter(
    (link) => getActiveSdk(link.href).id === activeSdk.id,
  );
  const currentIndex = ownLinks.findIndex((link) => link.isCurrent);

  const prevOverride = starlightRoute.entry.data.prev;
  const nextOverride = starlightRoute.entry.data.next;

  if (prevOverride === false) {
    starlightRoute.pagination.prev = undefined;
  } else if (typeof prevOverride !== "object") {
    starlightRoute.pagination.prev =
      currentIndex > 0 ? ownLinks[currentIndex - 1] : undefined;
  }

  if (nextOverride === false) {
    starlightRoute.pagination.next = undefined;
  } else if (typeof nextOverride !== "object") {
    starlightRoute.pagination.next =
      currentIndex >= 0 && currentIndex < ownLinks.length - 1
        ? ownLinks[currentIndex + 1]
        : undefined;
  }
});
