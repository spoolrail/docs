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
        "One API across RabbitMQ, AWS SNS/SQS, and Google Pub/Sub, with handlers running on Laravel queues.",
      head: [
        {
          tag: "meta",
          attrs: {
            property: "og:image",
            content: "https://www.spoolrail.com/social-card-671cb8da.jpg",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:type",
            content: "image/jpeg",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:width",
            content: "2720",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:height",
            content: "1530",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:alt",
            content:
              "Spoolrail logo and tagline beside a train crossing a misty bridge.",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image",
            content: "https://www.spoolrail.com/social-card-671cb8da.jpg",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image:alt",
            content:
              "Spoolrail logo and tagline beside a train crossing a misty bridge.",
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
      plugins: [
        starlightThemeBlack({
          navLinks: [
            { label: "Overview", link: "/" },
            {
              label: "Documentation",
              link: "/installation/",
            },
          ],
          docs: {
            showMarkdownActions: false,
          },
        }),
      ],
      sidebar: [
        {
          label: "Start Here",
          items: ["index", "installation", "upgrading"],
        },
        {
          label: "Core",
          items: [
            "publishing-messages",
            "subscriptions",
            "handlers",
            "running-consumers",
          ],
        },
        {
          label: "Drivers",
          items: ["rabbitmq", "aws-sns-sqs", "google-pub-sub"],
        },
        {
          label: "Advanced",
          items: [
            "transactional-outbox",
            "testing",
            "events",
            "interoperability",
            "custom-drivers",
          ],
        },
      ],
    }),
  ],
});
