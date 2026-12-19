// @ts-ignore
import readingProgressScript from "./scripts/readingProgress.inline"
import styles from "./styles/readingProgress.scss"
import { QuartzComponent, QuartzComponentConstructor } from "./types"

const ReadingProgress: QuartzComponent = () => {
  return (
    <div class="reading-progress-track" aria-hidden="true">
      <div class="reading-progress-bar" data-reading-progress-bar></div>
    </div>
  )
}

ReadingProgress.afterDOMLoaded = readingProgressScript
ReadingProgress.css = styles

export default (() => ReadingProgress) satisfies QuartzComponentConstructor
