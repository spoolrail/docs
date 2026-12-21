import { defineRouteMiddleware } from "@astrojs/starlight/route-data";

import { markdownPathForId } from "./markdown";

export const onRequest = defineRouteMiddleware((context) => {
  const { starlightRoute } = context.locals;

  if (starlightRoute.id === "404") {
    return;
  }

  starlightRoute.head.push({
    tag: "link",
    attrs: {
      rel: "alternate",
      type: "text/markdown",
      href: markdownPathForId(starlightRoute.id),
    },
  });
});
