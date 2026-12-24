import starlight from "@astrojs/starlight";
import { defineConfig, fontProviders } from "astro/config";

export default defineConfig({
  site: "https://www.spoolrail.com",
  fonts: [
    {
      provider: fontProviders.fontshare(),
      name: "Switzer",
      cssVariable: "--font-sans",
      weights: [400, 500, 600, 700, 800],
      styles: ["normal"],
    },
    {
      provider: fontProviders.fontsource(),
      name: "Geist Mono",
      cssVariable: "--font-mono",
      weights: [400, 500],
      styles: ["normal", "italic"],
    },
  ],
  // Keeps Starlight's own styles easy to override.
  scopedStyleStrategy: "where",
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
            content: "https://www.spoolrail.com/social-card-1cd65df2.png",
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
            content: "2400",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:height",
            content: "1260",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:alt",
            content:
              "Spoolrail logo, Message brokering for Laravel tagline, and supported drivers beside intersecting colored transit lines.",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image",
            content: "https://www.spoolrail.com/social-card-1cd65df2.png",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image:alt",
            content:
              "Spoolrail logo, Message brokering for Laravel tagline, and supported drivers beside intersecting colored transit lines.",
          },
        },
      ],
      favicon: "/favicon.svg",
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
        Head: "./src/components/Head.astro",
        Header: "./src/components/Header.astro",
        Hero: "./src/components/Hero.astro",
        MarkdownContent: "./src/components/MarkdownContent.astro",
        PageFrame: "./src/components/PageFrame.astro",
        PageTitle: "./src/components/PageTitle.astro",
        Pagination: "./src/components/Pagination.astro",
        Sidebar: "./src/components/Sidebar.astro",
      },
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
