document.addEventListener("nav", () => {
  const bar = document.querySelector<HTMLElement>("[data-reading-progress-bar]")
  if (!bar) return

  let ticking = false

  const updateProgress = () => {
    ticking = false
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0
    const scrollableHeight =
      document.documentElement.scrollHeight - document.documentElement.clientHeight

    if (scrollableHeight <= 40) {
      bar.style.transform = "scaleX(0)"
      bar.classList.remove("is-active")
      return
    }

    const ratio = Math.min(1, Math.max(0, scrollTop / scrollableHeight))
    bar.style.transform = `scaleX(${ratio})`
    bar.classList.toggle("is-active", ratio > 0.005)
  }

  const onScrollOrResize = () => {
    if (!ticking) {
      ticking = true
      window.requestAnimationFrame(updateProgress)
    }
  }

  updateProgress()
  window.addEventListener("scroll", onScrollOrResize, { passive: true })
  window.addEventListener("resize", onScrollOrResize, { passive: true })

  window.addCleanup(() => {
    window.removeEventListener("scroll", onScrollOrResize)
    window.removeEventListener("resize", onScrollOrResize)
  })
})
