# AGENTS.md

This repository is Shinerio's personal blog built on **Quartz v4** (`shinerio.site`).

## Architecture & Key Files

- `quartz.config.ts` — Quartz v4 site configuration (`baseUrl: "shinerio.site"`, `locale: "zh-CN"`, `Plugin.CNAME()`, and automatic `ignorePatterns` loaded from `blacklist.json`).
- `blacklist.json` — Declarative exclusion list for folders/files/globs not published from the private Obsidian vault.
- `quartz.layout.ts` — Page layouts (Search, Darkmode, ReaderMode, PresenterMode, Explorer, Graph, TableOfContents, Backlinks, homepage RecentNotes).
- `quartz/components/PresenterMode.tsx`, `quartz/components/scripts/presenter.inline.ts`, `quartz/components/styles/presenter.scss` — Custom fullscreen presenter mode with hoverable right-edge TOC, pen drawing, text highlighting, undo/clear, and keyboard shortcuts.
- `quartz/components/scripts/search.inline.ts` — FlexSearch client search enhanced to search `title`, `tags`, and `content` simultaneously in normal queries while preserving `#tag` syntax.
- `site-index.md` — Fallback homepage copied to `content/index.md` during CI if the private vault does not provide one.
- `.github/workflows/deploy.yml` — GitHub Actions workflow pulling private repo `shinerio/obsidian` into `content/`, building with `npx quartz build`, and deploying `public/` to GitHub Pages on `push`, `repository_dispatch` (`notes-updated`), `workflow_dispatch`, and `schedule`.

## Common Commands

```bash
npm ci
npm run check
npx quartz build
npx quartz build --serve
```
