import { Components, Jsx, toJsxRuntime } from "hast-util-to-jsx-runtime"
import { Element, ElementContent, Node, Parent, Root } from "hast"
import { Fragment, jsx, jsxs } from "preact/jsx-runtime"
import { trace } from "./trace"
import { type FilePath } from "./path"

const VALID_TAG_NAME = /^[a-zA-Z][a-zA-Z0-9:-]*$/
const VALID_ATTR_NAME = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/

function sanitizeInvalidHtmlElements(node: Node): void {
  if (!("children" in node) || !Array.isArray((node as Parent).children)) {
    return
  }

  const parent = node as Parent
  const nextChildren: ElementContent[] = []

  for (const child of parent.children) {
    if (child.type === "element") {
      const el = child as Element
      sanitizeInvalidHtmlElements(el)

      if (!VALID_TAG_NAME.test(el.tagName)) {
        const attrText = Object.keys(el.properties ?? {})
          .map((key) => {
            const val = el.properties?.[key]
            if (val === true || val === "") return key
            if (Array.isArray(val)) return `${key}="${val.join(" ")}"`
            return `${key}="${String(val)}"`
          })
          .join(" ")
        const openTag = attrText ? `<${el.tagName} ${attrText}>` : `<${el.tagName}>`
        nextChildren.push({ type: "text", value: openTag })
        if (el.children.length > 0) {
          nextChildren.push(...el.children)
        }
        continue
      }

      if (el.properties) {
        const cleanProps: Record<string, any> = {}
        for (const [key, value] of Object.entries(el.properties)) {
          if (VALID_ATTR_NAME.test(key)) {
            cleanProps[key] = value
          }
        }
        el.properties = cleanProps
      }
    }

    nextChildren.push(child as ElementContent)
  }

  parent.children = nextChildren
}

const customComponents: Components = {
  table: (props) => (
    <div class="table-container">
      <table {...props} />
    </div>
  ),
}

export function htmlToJsx(fp: FilePath, tree: Node) {
  try {
    sanitizeInvalidHtmlElements(tree)
    return toJsxRuntime(tree as Root, {
      Fragment,
      jsx: jsx as Jsx,
      jsxs: jsxs as Jsx,
      elementAttributeNameCase: "html",
      components: customComponents,
    })
  } catch (e) {
    trace(`Failed to parse Markdown in \`${fp}\` into JSX`, e as Error)
  }
}
