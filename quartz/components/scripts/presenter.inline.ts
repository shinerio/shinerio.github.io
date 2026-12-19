const MODE_BROWSE = "browse" as const
const MODE_DRAW = "draw" as const
const MODE_HIGHLIGHT = "highlight" as const
type PresenterModeType = typeof MODE_BROWSE | typeof MODE_DRAW | typeof MODE_HIGHLIGHT

const SVG_NS = "http://www.w3.org/2000/svg"
const PRESENTER_TOC_ACTIVE_OFFSET = 110
const PRESENTER_TOC_SCROLL_OFFSET = 40
const PRESENTER_TOC_CLOSE_DELAY = 140

interface MenuItem {
  action: "mode" | "undo" | "clear" | "exit"
  mode?: PresenterModeType
  label: string
  shortcut: string
}

const MENU_ITEMS: MenuItem[] = [
  { action: "mode", mode: MODE_BROWSE, label: "浏览模式", shortcut: "B" },
  { action: "mode", mode: MODE_DRAW, label: "画笔批注", shortcut: "D" },
  { action: "mode", mode: MODE_HIGHLIGHT, label: "文本高亮", shortcut: "H" },
  { action: "undo", label: "撤销上一步", shortcut: "Ctrl+Z" },
  { action: "clear", label: "清空批注", shortcut: "C" },
  { action: "exit", label: "退出演讲模式", shortcut: "Esc" },
]

const MODE_LABELS: Record<PresenterModeType, string> = {
  browse: "浏览",
  draw: "画笔",
  highlight: "高亮",
}

const EXCLUDED_SELECTION_SELECTOR = [
  "pre",
  "code",
  "button",
  "input",
  "textarea",
  "select",
  ".article-presenter-menu",
  ".article-presenter-badge",
  ".article-presenter-toc",
].join(", ")

interface Point {
  x: number
  y: number
}

interface TocTarget {
  link: HTMLAnchorElement
  heading: HTMLElement
}

interface PresenterState {
  active: boolean
  mode: PresenterModeType
  shell: HTMLDivElement | null
  shellInner: HTMLDivElement | null
  stage: HTMLDivElement | null
  presenterArticle: HTMLElement | null
  presenterContent: HTMLElement | null
  toc: HTMLDivElement | null
  tocTrigger: HTMLDivElement | null
  tocLinks: HTMLAnchorElement[]
  tocTargets: TocTarget[]
  tocCloseTimer: number | null
  menu: HTMLDivElement | null
  badge: HTMLButtonElement | null
  annotations: HTMLDivElement | null
  canvas: SVGSVGElement | null
  interaction: HTMLDivElement | null
  drawing: boolean
  currentPath: SVGPathElement | null
  currentPoints: Point[]
  annotationHistory: Element[]
  badgeTimer: number | null
  highlightCount: number
  moveHandler: ((event: MouseEvent) => void) | null
  upHandler: ((event: MouseEvent) => void) | null
  keyHandler: ((event: KeyboardEvent) => void) | null
  resizeHandler: (() => void) | null
  clickHandler: ((event: MouseEvent) => void) | null
  contextHandler: ((event: MouseEvent) => void) | null
  scrollHandler: (() => void) | null
  fullscreenHandler: (() => void) | null
}

function createInitialState(): PresenterState {
  return {
    active: false,
    mode: MODE_BROWSE,
    shell: null,
    shellInner: null,
    stage: null,
    presenterArticle: null,
    presenterContent: null,
    toc: null,
    tocTrigger: null,
    tocLinks: [],
    tocTargets: [],
    tocCloseTimer: null,
    menu: null,
    badge: null,
    annotations: null,
    canvas: null,
    interaction: null,
    drawing: false,
    currentPath: null,
    currentPoints: [],
    annotationHistory: [],
    badgeTimer: null,
    highlightCount: 0,
    moveHandler: null,
    upHandler: null,
    keyHandler: null,
    resizeHandler: null,
    clickHandler: null,
    contextHandler: null,
    scrollHandler: null,
    fullscreenHandler: null,
  }
}

function findHeadingById(root: HTMLElement | null, id: string): HTMLElement | null {
  if (!root || !id) return null
  const candidates = Array.from(root.querySelectorAll<HTMLElement>("[id]"))
  for (const candidate of candidates) {
    if (candidate.id === id) {
      return candidate
    }
  }
  return null
}

function resolveActiveHeadingId(headingTargets: TocTarget[], offsetTop: number): string | null {
  if (headingTargets.length === 0) return null
  let currentId = headingTargets[0].heading.id
  for (const item of headingTargets) {
    const top = item.heading.getBoundingClientRect().top
    if (top - offsetTop <= 0) {
      currentId = item.heading.id
    } else {
      break
    }
  }
  return currentId
}

function toElement(node: Node | null): Element | null {
  if (!node) return null
  if (node.nodeType === Node.ELEMENT_NODE) return node as Element
  return node.parentElement || null
}

function clearSelection() {
  const selection = window.getSelection()
  if (selection) {
    selection.removeAllRanges()
  }
}

function buildPathData(points: Point[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`).join(" ")
}

function buildPresenterDocument(): { wrapper: HTMLElement; content: HTMLElement } | null {
  const sourceArticle = document.querySelector<HTMLElement>(".center > article")
  if (!sourceArticle) return null

  const wrapper = document.createElement("div")
  wrapper.className = "article-presenter-article"

  const header = document.createElement("header")
  header.className = "article-presenter-header"

  const titleEl = document.querySelector<HTMLElement>(".center .page-header .article-title")
  if (titleEl) {
    header.appendChild(titleEl.cloneNode(true))
  }

  const metaEl = document.querySelector<HTMLElement>(".center .page-header .content-meta")
  if (metaEl) {
    header.appendChild(metaEl.cloneNode(true))
  }

  const tagsEl = document.querySelector<HTMLElement>(".center .page-header .tags")
  if (tagsEl) {
    header.appendChild(tagsEl.cloneNode(true))
  }

  if (header.childElementCount > 0) {
    wrapper.appendChild(header)
  }

  const clonedArticle = sourceArticle.cloneNode(true) as HTMLElement
  clonedArticle.classList.add("article-presenter-content")
  wrapper.appendChild(clonedArticle)

  return { wrapper, content: clonedArticle }
}

function buildPresenterToc(state: PresenterState) {
  const sourceToc = document.querySelector<HTMLElement>(".toc")
  if (!sourceToc || !state.presenterArticle) return

  const sourceLinks = Array.from(
    sourceToc.querySelectorAll<HTMLAnchorElement>(".toc-content a[href^='#']"),
  )
  if (sourceLinks.length === 0) return

  const toc = document.createElement("div")
  toc.className = "article-presenter-toc"
  toc.setAttribute("aria-label", "文章目录")

  const card = document.createElement("div")
  card.className = "article-presenter-toc-card"

  const title = document.createElement("div")
  title.className = "article-presenter-toc-title"
  title.textContent = "目录"
  card.appendChild(title)

  const list = document.createElement("ul")
  list.className = "article-presenter-toc-list"

  const tocLinks: HTMLAnchorElement[] = []
  const tocTargets: TocTarget[] = []

  for (const srcLink of sourceLinks) {
    const href = srcLink.getAttribute("href") || ""
    const headingId = decodeURIComponent(href.slice(1))
    const heading = findHeadingById(state.presenterArticle, headingId)
    if (!heading) continue

    const li = document.createElement("li")
    const parentLi = srcLink.closest("li")
    if (parentLi) {
      const depthClass = Array.from(parentLi.classList).find((cls) => cls.startsWith("depth-"))
      if (depthClass) li.classList.add(depthClass)
    }

    const link = document.createElement("a")
    link.href = `#${heading.id}`
    link.className = "toc-link"
    link.textContent = srcLink.textContent || ""
    link.addEventListener("click", (event) => {
      if (!state.shellInner || !state.stage) return
      event.preventDefault()
      const stageRect = state.stage.getBoundingClientRect()
      const nextScrollTop =
        heading.getBoundingClientRect().top - stageRect.top - PRESENTER_TOC_SCROLL_OFFSET

      state.shellInner.scrollTo({
        top: Math.max(0, nextScrollTop),
        behavior: "smooth",
      })
      setPresenterTocActive(state, heading.id)
    })

    li.appendChild(link)
    list.appendChild(li)
    tocLinks.push(link)
    tocTargets.push({ link, heading })
  }

  if (tocTargets.length === 0) return

  card.appendChild(list)
  toc.appendChild(card)

  const tocTrigger = document.createElement("div")
  tocTrigger.className = "article-presenter-toc-trigger"
  tocTrigger.setAttribute("aria-hidden", "true")

  const show = () => showPresenterToc(state)
  const queueHide = () => queueHidePresenterToc(state)

  tocTrigger.addEventListener("mouseenter", show)
  tocTrigger.addEventListener("mouseleave", queueHide)
  toc.addEventListener("mouseenter", show)
  toc.addEventListener("mouseleave", queueHide)
  toc.addEventListener("focusin", show)
  toc.addEventListener("focusout", (event) => {
    if (toc.contains(event.relatedTarget as Node | null)) return
    queueHidePresenterToc(state)
  })

  state.toc = toc
  state.tocTrigger = tocTrigger
  state.tocLinks = tocLinks
  state.tocTargets = tocTargets
}

function showPresenterToc(state: PresenterState) {
  if (!state.toc) return
  if (state.tocCloseTimer !== null) {
    window.clearTimeout(state.tocCloseTimer)
    state.tocCloseTimer = null
  }
  state.toc.classList.add("is-visible")
  state.tocTrigger?.classList.add("is-active")
  syncPresenterToc(state)
}

function queueHidePresenterToc(state: PresenterState) {
  if (state.tocCloseTimer !== null) {
    window.clearTimeout(state.tocCloseTimer)
  }
  state.tocCloseTimer = window.setTimeout(() => {
    hidePresenterToc(state)
  }, PRESENTER_TOC_CLOSE_DELAY)
}

function hidePresenterToc(state: PresenterState) {
  if (state.tocCloseTimer !== null) {
    window.clearTimeout(state.tocCloseTimer)
    state.tocCloseTimer = null
  }
  state.toc?.classList.remove("is-visible")
  state.tocTrigger?.classList.remove("is-active")
}

function setPresenterTocActive(state: PresenterState, id: string | null) {
  for (const link of state.tocLinks) {
    const href = link.getAttribute("href") || ""
    link.classList.toggle("active", Boolean(id) && href === `#${id}`)
  }
}

function syncPresenterToc(state: PresenterState) {
  if (state.tocTargets.length === 0) return
  const activeId = resolveActiveHeadingId(state.tocTargets, PRESENTER_TOC_ACTIVE_OFFSET)
  setPresenterTocActive(state, activeId)
}

function updateStageBounds(state: PresenterState) {
  if (!state.stage || !state.canvas || !state.annotations || !state.interaction) return
  const width = Math.max(state.stage.scrollWidth, state.stage.offsetWidth)
  const height = Math.max(state.stage.scrollHeight, state.stage.offsetHeight)

  state.annotations.style.width = `${width}px`
  state.annotations.style.height = `${height}px`
  state.interaction.style.width = `${width}px`
  state.interaction.style.height = `${height}px`
  state.canvas.setAttribute("viewBox", `0 0 ${width} ${height}`)
  state.canvas.setAttribute("width", String(width))
  state.canvas.setAttribute("height", String(height))
}

function getStagePoint(state: PresenterState, event: MouseEvent): Point {
  const stageRect = state.stage!.getBoundingClientRect()
  return {
    x: event.clientX - stageRect.left,
    y: event.clientY - stageRect.top,
  }
}

function startPath(state: PresenterState, event: MouseEvent) {
  if (!state.canvas) return
  updateStageBounds(state)
  state.drawing = true
  state.currentPoints = [getStagePoint(state, event)]
  state.currentPath = document.createElementNS(SVG_NS, "path")
  state.currentPath.setAttribute("fill", "none")
  state.currentPath.setAttribute("stroke", "#d9910b")
  state.currentPath.setAttribute("stroke-width", "4")
  state.currentPath.setAttribute("stroke-linecap", "round")
  state.currentPath.setAttribute("stroke-linejoin", "round")
  state.currentPath.setAttribute("d", buildPathData(state.currentPoints))
  state.canvas.appendChild(state.currentPath)
}

function appendPathPoint(state: PresenterState, event: MouseEvent) {
  if (!state.currentPath) return
  const point = getStagePoint(state, event)
  const lastPoint = state.currentPoints[state.currentPoints.length - 1]
  if (lastPoint && Math.abs(lastPoint.x - point.x) < 1 && Math.abs(lastPoint.y - point.y) < 1) {
    return
  }
  state.currentPoints.push(point)
  state.currentPath.setAttribute("d", buildPathData(state.currentPoints))
}

function finishPath(state: PresenterState) {
  if (!state.currentPath) return
  if (state.currentPoints.length < 2) {
    state.currentPath.remove()
  } else {
    state.annotationHistory.push(state.currentPath)
  }
  state.currentPath = null
  state.currentPoints = []
  state.drawing = false
}

function isSelectionAllowed(range: Range, eventTarget: EventTarget | null): boolean {
  const elements = [
    toElement(eventTarget as Node | null),
    toElement(range.startContainer),
    toElement(range.endContainer),
  ]
  return elements.every((element) => {
    if (!element) return true
    return !element.closest(EXCLUDED_SELECTION_SELECTOR)
  })
}

function addSelectionHighlight(state: PresenterState, eventTarget: EventTarget | null) {
  if (!state.presenterContent || !state.stage || !state.annotations) return
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return

  const range = selection.getRangeAt(0)
  if (!state.presenterContent.contains(range.commonAncestorContainer)) {
    clearSelection()
    return
  }

  if (!isSelectionAllowed(range, eventTarget)) {
    clearSelection()
    return
  }

  const stageRect = state.stage.getBoundingClientRect()
  const rects = Array.from(range.getClientRects()).filter(
    (rect) => rect.width > 2 && rect.height > 2,
  )
  if (rects.length === 0) {
    clearSelection()
    return
  }

  const group = document.createElement("div")
  group.className = "article-presenter-highlight-group"
  group.setAttribute("data-highlight-id", String(++state.highlightCount))

  for (const rect of rects) {
    const marker = document.createElement("div")
    marker.className = "article-presenter-highlight-rect"
    marker.style.left = `${rect.left - stageRect.left}px`
    marker.style.top = `${rect.top - stageRect.top}px`
    marker.style.width = `${rect.width}px`
    marker.style.height = `${rect.height}px`
    group.appendChild(marker)
  }

  state.annotations.appendChild(group)
  state.annotationHistory.push(group)
  clearSelection()
}

function updateMenuState(state: PresenterState) {
  if (!state.menu) return
  state.menu.querySelectorAll<HTMLButtonElement>("button[data-mode]").forEach((button) => {
    button.classList.toggle("is-active", button.getAttribute("data-mode") === state.mode)
  })
}

function updateBadge(state: PresenterState) {
  if (!state.badge) return
  state.badge.innerHTML = `演讲模式：<span class="article-presenter-mode-text">${MODE_LABELS[state.mode]}</span> <span class="article-presenter-badge-hint">右键菜单 · Esc 退出</span>`
  state.badge.classList.add("visible")
}

function flashBadge(state: PresenterState, message: string) {
  if (!state.badge) return
  if (state.badgeTimer !== null) {
    window.clearTimeout(state.badgeTimer)
  }
  state.badge.textContent = message
  state.badge.classList.add("visible")
  state.badgeTimer = window.setTimeout(() => {
    if (state.active) {
      updateBadge(state)
    }
  }, 1100)
}

function setMode(state: PresenterState, mode: PresenterModeType) {
  if (!state.shell) return
  state.mode = mode
  state.shell.classList.remove(
    "presenter-mode-browse",
    "presenter-mode-draw",
    "presenter-mode-highlight",
  )
  state.shell.classList.add(`presenter-mode-${mode}`)
  updateMenuState(state)
  updateBadge(state)
}

function openMenu(state: PresenterState, clientX: number, clientY: number) {
  if (!state.menu) return
  const padding = 16
  state.menu.classList.add("visible")
  updateMenuState(state)

  const menuRect = state.menu.getBoundingClientRect()
  const left = Math.min(Math.max(padding, clientX), window.innerWidth - menuRect.width - padding)
  const top = Math.min(Math.max(padding, clientY), window.innerHeight - menuRect.height - padding)

  state.menu.style.left = `${left}px`
  state.menu.style.top = `${top}px`
}

function hideMenu(state: PresenterState) {
  state.menu?.classList.remove("visible")
}

function undoLastAnnotation(state: PresenterState) {
  const lastNode = state.annotationHistory.pop()
  if (!lastNode) {
    flashBadge(state, "暂无可撤销的批注")
    return
  }
  lastNode.parentNode?.removeChild(lastNode)
  flashBadge(state, "已撤销上一步批注")
}

function clearAnnotations(state: PresenterState) {
  if (state.annotations) {
    state.annotations.innerHTML = ""
  }
  if (state.canvas) {
    while (state.canvas.firstChild) {
      state.canvas.removeChild(state.canvas.firstChild)
    }
  }
  state.annotationHistory = []
}

function exitPresenter(state: PresenterState) {
  if (!state.active) return

  state.active = false
  clearAnnotations(state)
  clearSelection()
  hidePresenterToc(state)
  hideMenu(state)

  if (state.badgeTimer !== null) {
    window.clearTimeout(state.badgeTimer)
    state.badgeTimer = null
  }
  if (state.tocCloseTimer !== null) {
    window.clearTimeout(state.tocCloseTimer)
    state.tocCloseTimer = null
  }

  document.body.classList.remove("presenter-shell-open")

  if (state.shellInner && state.scrollHandler) {
    state.shellInner.removeEventListener("scroll", state.scrollHandler)
  }
  if (state.moveHandler) document.removeEventListener("mousemove", state.moveHandler)
  if (state.upHandler) document.removeEventListener("mouseup", state.upHandler)
  if (state.keyHandler) document.removeEventListener("keydown", state.keyHandler)
  if (state.resizeHandler) window.removeEventListener("resize", state.resizeHandler)
  if (state.fullscreenHandler) {
    document.removeEventListener("fullscreenchange", state.fullscreenHandler)
  }

  if (document.fullscreenElement === state.shell && document.exitFullscreen) {
    document.exitFullscreen().catch(() => undefined)
  }

  state.shell?.remove()

  Object.assign(state, createInitialState())
}

function enterPresenter(state: PresenterState) {
  if (state.active) return

  const doc = buildPresenterDocument()
  if (!doc) return

  state.active = true
  state.shell = document.createElement("div")
  state.shell.className = "article-presenter-shell presenter-mode-browse"

  state.shellInner = document.createElement("div")
  state.shellInner.className = "article-presenter-shell-inner"

  state.stage = document.createElement("div")
  state.stage.className = "article-presenter-stage"

  state.presenterArticle = doc.wrapper
  state.presenterContent = doc.content

  const documentWrap = document.createElement("div")
  documentWrap.className = "article-presenter-document"
  documentWrap.appendChild(state.presenterArticle)

  state.annotations = document.createElement("div")
  state.annotations.className = "article-presenter-annotations"

  state.canvas = document.createElementNS(SVG_NS, "svg")
  state.canvas.setAttribute("class", "article-presenter-canvas")
  state.canvas.setAttribute("aria-hidden", "true")

  state.interaction = document.createElement("div")
  state.interaction.className = "article-presenter-interaction"

  buildPresenterToc(state)

  state.menu = document.createElement("div")
  state.menu.className = "article-presenter-menu"
  state.menu.innerHTML = [
    '<div class="article-presenter-menu-header">演讲者控制</div>',
    ...MENU_ITEMS.map((item) => {
      const modeAttr = item.mode ? ` data-mode="${item.mode}"` : ""
      return (
        `<button type="button" data-action="${item.action}"${modeAttr}>` +
        `<span>${item.label}</span>` +
        `<span class="article-presenter-menu-shortcut">${item.shortcut}</span>` +
        "</button>"
      )
    }),
  ].join("")

  state.badge = document.createElement("button")
  state.badge.type = "button"
  state.badge.className = "article-presenter-badge"
  state.badge.addEventListener("click", (event) => {
    event.stopPropagation()
    const rect = state.badge!.getBoundingClientRect()
    openMenu(state, rect.right - 220, rect.bottom + 8)
  })

  state.stage.appendChild(documentWrap)
  state.stage.appendChild(state.annotations)
  state.stage.appendChild(state.canvas)
  state.stage.appendChild(state.interaction)
  state.shellInner.appendChild(state.stage)
  state.shell.appendChild(state.shellInner)
  if (state.tocTrigger) state.shell.appendChild(state.tocTrigger)
  if (state.toc) state.shell.appendChild(state.toc)
  state.shell.appendChild(state.menu)
  state.shell.appendChild(state.badge)
  document.body.appendChild(state.shell)

  document.body.classList.add("presenter-shell-open")
  setMode(state, MODE_BROWSE)
  updateStageBounds(state)
  syncPresenterToc(state)

  state.moveHandler = (event) => {
    if (!state.active) return
    if (state.drawing) appendPathPoint(state, event)
  }

  state.upHandler = (event) => {
    if (!state.active) return
    if (state.drawing && event.button === 0) finishPath(state)
    if (state.mode === MODE_HIGHLIGHT && event.button === 0) {
      window.setTimeout(() => addSelectionHighlight(state, event.target), 0)
    }
  }

  state.keyHandler = (event) => {
    if (!state.active) return
    if (event.key === "Escape") {
      event.preventDefault()
      exitPresenter(state)
      return
    }
    const target = event.target as HTMLElement | null
    if (target && /input|textarea|select/i.test(target.tagName)) return

    const key = event.key.toLowerCase()
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault()
      undoLastAnnotation(state)
    } else if (key === "b") {
      setMode(state, MODE_BROWSE)
    } else if (key === "d") {
      setMode(state, MODE_DRAW)
    } else if (key === "h") {
      setMode(state, MODE_HIGHLIGHT)
    } else if (key === "c") {
      clearAnnotations(state)
      flashBadge(state, "已清空所有批注")
    }
  }

  state.resizeHandler = () => {
    if (state.active) {
      updateStageBounds(state)
      syncPresenterToc(state)
    }
  }

  state.scrollHandler = () => {
    if (state.active) {
      updateStageBounds(state)
      syncPresenterToc(state)
    }
  }

  state.clickHandler = (event) => {
    if (!state.active) return
    const target = event.target as HTMLElement | null
    if (
      !target?.closest(".article-presenter-menu") &&
      !target?.closest(".article-presenter-badge")
    ) {
      hideMenu(state)
    }
  }

  state.contextHandler = (event) => {
    if (!state.active) return
    event.preventDefault()
    openMenu(state, event.clientX, event.clientY)
  }

  state.fullscreenHandler = () => {
    if (state.active && !document.fullscreenElement) {
      updateStageBounds(state)
      syncPresenterToc(state)
    }
  }

  document.addEventListener("mousemove", state.moveHandler)
  document.addEventListener("mouseup", state.upHandler)
  document.addEventListener("keydown", state.keyHandler)
  window.addEventListener("resize", state.resizeHandler)
  document.addEventListener("fullscreenchange", state.fullscreenHandler)
  state.shellInner.addEventListener("scroll", state.scrollHandler, { passive: true })
  state.shell.addEventListener("click", state.clickHandler)
  state.shell.addEventListener("contextmenu", state.contextHandler)

  state.interaction.addEventListener("mousedown", (event) => {
    if (!state.active || state.mode !== MODE_DRAW || event.button !== 0) return
    event.preventDefault()
    startPath(state, event)
  })

  state.menu.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
      "button[data-action]",
    )
    if (!button) return
    const action = button.getAttribute("data-action")
    if (action === "mode") {
      setMode(state, (button.getAttribute("data-mode") as PresenterModeType) || MODE_BROWSE)
      hideMenu(state)
    } else if (action === "undo") {
      undoLastAnnotation(state)
      hideMenu(state)
    } else if (action === "clear") {
      clearAnnotations(state)
      hideMenu(state)
      flashBadge(state, "已清空所有批注")
    } else if (action === "exit") {
      exitPresenter(state)
    }
  })

  flashBadge(state, "已进入演讲者模式（右键打开菜单）")

  if (state.shell.requestFullscreen) {
    state.shell.requestFullscreen().catch(() => undefined)
  }
}

document.addEventListener("nav", () => {
  const state = createInitialState()
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-presenter-toggle]"),
  )
  const hasArticle = Boolean(document.querySelector(".center > article"))
  const isCoarsePointer = window.matchMedia && window.matchMedia("(pointer: coarse)").matches

  const onToggle = () => {
    if (state.active) {
      exitPresenter(state)
    } else {
      enterPresenter(state)
    }
  }

  for (const btn of buttons) {
    btn.hidden = !hasArticle || isCoarsePointer
    btn.addEventListener("click", onToggle)
    window.addCleanup(() => btn.removeEventListener("click", onToggle))
  }

  window.addCleanup(() => {
    if (state.active) {
      exitPresenter(state)
    }
  })
})
