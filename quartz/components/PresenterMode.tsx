// @ts-ignore
import presenterScript from "./scripts/presenter.inline"
import styles from "./styles/presenter.scss"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { classNames } from "../util/lang"

const PresenterMode: QuartzComponent = ({ displayClass }: QuartzComponentProps) => {
  return (
    <button
      type="button"
      class={classNames(displayClass, "presentermode")}
      data-presenter-toggle
      aria-label="演讲者模式（全屏演示与批注）"
      title="演讲者模式（全屏演示与批注）"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="presenterIcon"
        aria-hidden="true"
      >
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
        <line x1="8" y1="21" x2="16" y2="21"></line>
        <line x1="12" y1="17" x2="12" y2="21"></line>
      </svg>
    </button>
  )
}

PresenterMode.afterDOMLoaded = presenterScript
PresenterMode.css = styles

export default (() => PresenterMode) satisfies QuartzComponentConstructor
