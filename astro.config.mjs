import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightThemeBlack from "starlight-theme-black";

import spoolrailMark from "./src/assets/spoolrail-mark.png";

export default defineConfig({
  site: "https://www.spoolrail.com",
  integrations: [
    starlight({
      title: "Spoolrail",
      description:
        "Broker-backed messaging for Laravel, with framework queues handling message execution.",
      head: [
        {
          tag: "meta",
          attrs: {
            property: "og:image",
            content: "https://www.spoolrail.com/social-card-5f1fd172.png",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:type",
            content: "image/png",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:width",
            content: "1730",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:height",
            content: "909",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:alt",
            content:
              "Spoolrail pixel-art message routing system with the logo and tagline.",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image",
            content: "https://www.spoolrail.com/social-card-5f1fd172.png",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image:alt",
            content:
              "Spoolrail pixel-art message routing system with the logo and tagline.",
          },
        },
        {
          tag: "script",
          content: `
            if (localStorage.getItem('starlight-theme') === null) {
              localStorage.setItem('starlight-theme', 'dark');
            }
          `,
        },
      ],
      favicon: "/favicon.svg",
      logo: {
        src: spoolrailMark,
        alt: "Spoolrail",
      },
      social: [
        {
          icon: "github",
          label: "Spoolrail on GitHub",
          href: "https://github.com/spoolrail/spoolrail",
        },
      ],
      customCss: ["./src/styles/spoolrail.css"],
      routeMiddleware: "./src/routeData.ts",
      components: {
        Sidebar: "./src/components/Sidebar.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
      },
      plugins: [
        starlightThemeBlack({
          navLinks: [
            { label: "Overview", link: "/" },
            {
              label: "Documentation",
              link: "/installation-and-configuration/",
            },
          ],
          docs: {
            showMarkdownActions: false,
          },
        }),
      ],
      sidebar: [
        {
          label: "Laravel PHP",
          items: [
            {
              label: "Start Here",
              items: ["index", "installation-and-configuration"],
            },
            {
              label: "Core",
              items: [
                "publishing-messages",
                "transactional-outbox",
                "subscriptions-and-handlers",
                "running-consumers",
                "delivery-guarantees",
              ],
            },
            {
              label: "Drivers",
              items: ["rabbitmq", "aws-sns-sqs", "google-pub-sub"],
            },
            {
              label: "Advanced",
              items: [
                "events",
                "testing",
                "custom-drivers",
                "interoperability",
              ],
            },
          ],
        },
        {
          label: "Laravel Go",
          items: [
            {
              label: "Laravel Go",
              items: ["go"],
            },
            {
              label: "Shared",
              items: [
                {
                  label: "Interoperability",
                  link: "/interoperability/",
                },
              ],
            },
          ],
        },
        {
          label: "Laravel Rust",
          items: [
            {
              label: "Laravel Rust",
              items: ["rust"],
            },
            {
              label: "Shared",
              items: [
                {
                  label: "Interoperability",
                  link: "/interoperability/",
                },
              ],
            },
          ],
        },
        {
          label: "Node.js",
          items: [
            {
              label: "Node.js",
              items: ["node"],
            },
            {
              label: "Shared",
              items: [
                {
                  label: "Interoperability",
                  link: "/interoperability/",
                },
              ],
            },
          ],
        },
      ],
    }),
  ],
});
