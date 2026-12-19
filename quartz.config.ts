import fs from "node:fs"
import path from "node:path"
import { QuartzConfig } from "./quartz/cfg"
import * as Plugin from "./quartz/plugins"

function loadIgnorePatterns(): string[] {
  const blacklistPath = path.resolve(process.cwd(), "blacklist.json")
  const rawEntries: string[] = JSON.parse(fs.readFileSync(blacklistPath, "utf-8"))
  const patterns = new Set<string>()

  for (const entry of rawEntries) {
    const trimmed = entry.trim().replace(/^\/+/, "")
    if (!trimmed) continue

    if (trimmed.endsWith("/")) {
      const dir = trimmed.slice(0, -1)
      patterns.add(dir)
      patterns.add(`${dir}/**`)
      patterns.add(`**/${dir}/**`)
    } else {
      patterns.add(trimmed)
    }
  }

  return Array.from(patterns)
}

/**
 * Quartz 4 Configuration
 *
 * See https://quartz.jzhao.xyz/configuration for more information.
 */
const config: QuartzConfig = {
  configuration: {
    pageTitle: "Shinerio's Blog",
    pageTitleSuffix: " · Shinerio's Blog",
    enableSPA: true,
    enablePopovers: true,
    analytics: null,
    locale: "zh-CN",
    baseUrl: "shinerio.site",
    ignorePatterns: loadIgnorePatterns(),
    defaultDateType: "created",
    theme: {
      fontOrigin: "googleFonts",
      cdnCaching: true,
      typography: {
        header: "Plus Jakarta Sans",
        body: "Inter",
        code: "JetBrains Mono",
      },
      colors: {
        lightMode: {
          light: "#fafafa",
          lightgray: "#e4e4e7",
          gray: "#71717a",
          darkgray: "#27272a",
          dark: "#09090b",
          secondary: "#4f46e5",
          tertiary: "#0284c7",
          highlight: "rgba(79, 70, 229, 0.08)",
          textHighlight: "rgba(56, 189, 248, 0.28)",
        },
        darkMode: {
          light: "#0b0d12",
          lightgray: "#1f2430",
          gray: "#7b849b",
          darkgray: "#d4dae6",
          dark: "#f4f7fb",
          secondary: "#818cf8",
          tertiary: "#38bdf8",
          highlight: "rgba(129, 140, 248, 0.14)",
          textHighlight: "rgba(56, 189, 248, 0.24)",
        },
      },
    },
  },
  plugins: {
    transformers: [
      Plugin.FrontMatter(),
      Plugin.CreatedModifiedDate({
        priority: ["frontmatter", "git", "filesystem"],
      }),
      Plugin.SyntaxHighlighting({
        theme: {
          light: "github-light",
          dark: "github-dark",
        },
        keepBackground: false,
      }),
      Plugin.ObsidianFlavoredMarkdown({ enableInHtmlEmbed: false }),
      Plugin.GitHubFlavoredMarkdown(),
      Plugin.TableOfContents(),
      Plugin.CrawlLinks({ markdownLinkResolution: "shortest" }),
      Plugin.Description(),
      Plugin.Latex({
        renderEngine: "katex",
        katexOptions: {
          strict: false,
          throwOnError: false,
        },
      }),
    ],
    filters: [Plugin.RemoveDrafts()],
    emitters: [
      Plugin.AliasRedirects(),
      Plugin.ComponentResources(),
      Plugin.ContentPage(),
      Plugin.FolderPage(),
      Plugin.TagPage(),
      Plugin.ContentIndex({
        enableSiteMap: true,
        enableRSS: true,
      }),
      Plugin.Assets(),
      Plugin.Static(),
      Plugin.Favicon(),
      Plugin.NotFoundPage(),
      Plugin.CNAME(),
    ],
  },
}

export default config
