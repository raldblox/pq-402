// @ts-check
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";
import { createStarlightTypeDocPlugin } from "starlight-typedoc";

const site = "https://pq-402.vercel.app";
const repo = "https://github.com/raldblox/pq-402";

// One TypeDoc instance per published package; the API pages are generated from
// the packages' source at build time, so they cannot drift from the code.
const packages = ["core", "scheme-qorechain", "server", "client"].map((name) => {
  const [plugin, sidebar] = createStarlightTypeDocPlugin();
  return {
    plugin: plugin({
      entryPoints: [`../packages/${name}/src/index.ts`],
      tsconfig: `../packages/${name}/tsconfig.build.json`,
      output: `api/${name}`,
      sidebar: { label: `@pq402/${name}`, collapsed: true },
      typeDoc: {
        name: `@pq402/${name}`,
        readme: "none",
        excludePrivate: true,
        excludeInternal: true,
        gitRevision: "main",
        sourceLinkTemplate: `${repo}/blob/{gitRevision}/{path}#L{line}`,
      },
    }),
    sidebar,
  };
});

export default defineConfig({
  site,
  integrations: [
    starlight({
      title: "PQ-402",
      description:
        "Charge for an HTTP API per request, paid with a post-quantum signature, with the answer sealed to the payer.",
      logo: { src: "./src/assets/logo.svg", alt: "PQ-402" },
      favicon: "/favicon.svg",
      social: [{ icon: "github", label: "GitHub", href: repo }],
      editLink: { baseUrl: `${repo}/edit/main/docs-site/` },
      customCss: ["./src/styles/theme.css"],
      head: [
        { tag: "meta", attrs: { property: "og:image", content: `${site}/social.png` } },
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" } },
      ],
      plugins: [
        ...packages.map((p) => p.plugin),
        // viem's JSDoc, inherited by the API pages, links to viem's own site.
        starlightLinksValidator({ exclude: ["/docs/glossary/**"] }),
      ],
      sidebar: [
        {
          label: "Getting started",
          items: ["start/prerequisites", "start/install", "start/quickstart", "start/testnet"],
        },
        {
          label: "Guides",
          items: [
            "guides/charge-for-a-route",
            "guides/pay-from-a-script",
            "guides/escrow",
            "guides/agent-budget",
            "guides/register-keys",
            "guides/sealing",
            "guides/errors-and-retries",
          ],
        },
        {
          label: "Concepts",
          items: [
            "concepts/x402",
            "concepts/how-it-works",
            "concepts/wire-format",
            "concepts/security-model",
          ],
        },
        {
          label: "Reference",
          items: [
            "reference/configuration",
            "reference/errors",
            "reference/network",
            "reference/scripts",
            { label: "API", items: packages.map((p) => p.sidebar) },
          ],
        },
        { label: "Proof", items: ["proof/recorded-run"] },
        { label: "Project", items: ["changelog", "security"] },
      ],
    }),
  ],
});
