"use client"

import type { MouseEvent } from "react"
import { ExternalLink } from "lucide-react"
import { useLabMode } from "@/components/lab/use-lab-mode"

/**
 * Opens Snowsight in its own window beside the steps. Giving a size makes browsers open a window rather than a tab;
 * the fixed name reuses that window on the next press. Without JavaScript, or if pop-ups are blocked, the link
 * still opens a tab.
 */
export function openSnowsightWindow(e: MouseEvent<HTMLAnchorElement>, url: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  const w = Math.max(900, Math.round(window.screen.availWidth * 0.6))
  const h = Math.max(700, window.screen.availHeight - 40)
  const left = Math.max(0, window.screen.availWidth - w)
  const win = window.open(url, "snowsight", `popup=yes,width=${w},height=${h},left=${left},top=0`)
  if (win) {
    e.preventDefault()
    win.opener = null // as rel="noreferrer" does for the tab: Snowsight gets no handle back to this page
    win.focus()
  }
}

/** Every page's way into Snowsight for this account. */
export function SnowsightButton() {
  const url = useLabMode().data?.snowsightUrl
  if (!url) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => openSnowsightWindow(e, url)}
      title="Opens Snowsight in its own window"
      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-heading text-xs font-extrabold uppercase tracking-wide text-[var(--sf-mid-blue)] hover:bg-white/90"
    >
      <ExternalLink className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Open Snowsight</span>
      <span className="sm:hidden">Snowsight</span>
    </a>
  )
}
