import fs from "fs"
import { execFileSync } from "child_process"
import { Repository } from "@napi-rs/simple-git"
import { QuartzTransformerPlugin } from "../types"
import path from "path"
import { styleText } from "util"

export interface Options {
  priority: ("frontmatter" | "git" | "filesystem")[]
}

const defaultOptions: Options = {
  priority: ["frontmatter", "git", "filesystem"],
}

// YYYY-MM-DD
const iso8601DateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/

interface GitDateMaps {
  created: Map<string, number>
  modified: Map<string, number>
}

const gitDateCache = new Map<string, GitDateMaps>()

function normalizeGitPath(p: string): string {
  return p.normalize("NFC").replace(/\\/g, "/").replace(/^\.\//, "")
}

function loadGitDateMaps(repoRoot: string): GitDateMaps {
  const cached = gitDateCache.get(repoRoot)
  if (cached) return cached

  const created = new Map<string, number>()
  const modified = new Map<string, number>()

  try {
    const output = execFileSync(
      "git",
      [
        "-C",
        repoRoot,
        "-c",
        "core.quotepath=false",
        "log",
        "--format=__COMMIT__%at",
        "--name-status",
        "--reverse",
        "-M",
      ],
      {
        encoding: "utf-8",
        maxBuffer: 128 * 1024 * 1024,
      },
    )

    let currentTsMs = 0
    for (const rawLine of output.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line) continue
      if (line.startsWith("__COMMIT__")) {
        const sec = Number(line.slice("__COMMIT__".length))
        currentTsMs = Number.isFinite(sec) ? sec * 1000 : 0
        continue
      }
      if (!currentTsMs) continue

      const parts = line.split("\t")
      if (parts.length < 2) continue

      const status = parts[0]
      if (status.startsWith("R") || status.startsWith("C")) {
        if (parts.length < 3) continue
        const oldPath = normalizeGitPath(parts[1])
        const newPath = normalizeGitPath(parts[2])
        const inheritedCreated = created.get(oldPath)
        if (inheritedCreated !== undefined && !created.has(newPath)) {
          created.set(newPath, inheritedCreated)
        } else if (!created.has(newPath)) {
          created.set(newPath, currentTsMs)
        }
        modified.set(newPath, currentTsMs)
      } else {
        const filePath = normalizeGitPath(parts[1])
        if (status === "D") {
          continue
        }
        if (!created.has(filePath)) {
          created.set(filePath, currentTsMs)
        }
        modified.set(filePath, currentTsMs)
      }
    }
  } catch (e) {
    console.log(
      styleText(
        "yellow",
        `\nWarning: failed to load git commit history for ${repoRoot}: ${(e as Error).message}`,
      ),
    )
  }

  const result = { created, modified }
  gitDateCache.set(repoRoot, result)
  return result
}

function coerceDate(fp: string, d: any): Date {
  // check ISO8601 date-only format
  // we treat this one as local midnight as the normal
  // js date ctor treats YYYY-MM-DD as UTC midnight
  if (typeof d === "string" && iso8601DateOnlyRegex.test(d)) {
    d = `${d}T00:00:00`
  }

  const dt = new Date(d)
  const invalidDate = isNaN(dt.getTime()) || dt.getTime() === 0
  if (invalidDate && d !== undefined) {
    console.log(
      styleText(
        "yellow",
        `\nWarning: found invalid date "${d}" in \`${fp}\`. Supported formats: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date#date_time_string_format`,
      ),
    )
  }

  return invalidDate ? new Date() : dt
}

type MaybeDate = undefined | string | number
export const CreatedModifiedDate: QuartzTransformerPlugin<Partial<Options>> = (userOpts) => {
  const opts = { ...defaultOptions, ...userOpts }
  return {
    name: "CreatedModifiedDate",
    markdownPlugins(ctx) {
      return [
        () => {
          let repo: Repository | undefined = undefined
          let repositoryWorkdir: string | undefined = undefined
          let gitDates: GitDateMaps | undefined = undefined
          if (opts.priority.includes("git")) {
            try {
              repo = Repository.discover(ctx.argv.directory)
              repositoryWorkdir = repo.workdir() ?? ctx.argv.directory
              gitDates = loadGitDateMaps(repositoryWorkdir)
            } catch (e) {
              console.log(
                styleText(
                  "yellow",
                  `\nWarning: couldn't find git repository for ${ctx.argv.directory}`,
                ),
              )
            }
          }

          return async (_tree, file) => {
            let created: MaybeDate = undefined
            let modified: MaybeDate = undefined
            let published: MaybeDate = undefined

            const fp = file.data.relativePath!
            const fullFp = file.data.filePath!
            for (const source of opts.priority) {
              if (source === "filesystem") {
                const st = await fs.promises.stat(fullFp)
                created ||= st.birthtimeMs
                modified ||= st.mtimeMs
              } else if (source === "frontmatter" && file.data.frontmatter) {
                created ||= file.data.frontmatter.created as MaybeDate
                modified ||= file.data.frontmatter.modified as MaybeDate
                published ||= file.data.frontmatter.published as MaybeDate
              } else if (source === "git" && repo && repositoryWorkdir) {
                try {
                  const relativePath = normalizeGitPath(path.relative(repositoryWorkdir, fullFp))
                  created ||= gitDates?.created.get(relativePath)
                  modified ||= gitDates?.modified.get(relativePath)
                } catch {
                  console.log(
                    styleText(
                      "yellow",
                      `\nWarning: ${file.data.filePath!} isn't yet tracked by git, dates will be inaccurate`,
                    ),
                  )
                }
              }
            }

            file.data.dates = {
              created: coerceDate(fp, created),
              modified: coerceDate(fp, modified),
              published: coerceDate(fp, published),
            }
          }
        },
      ]
    },
  }
}

declare module "vfile" {
  interface DataMap {
    dates: {
      created: Date
      modified: Date
      published: Date
    }
  }
}
