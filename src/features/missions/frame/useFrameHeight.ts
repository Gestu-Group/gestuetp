import { useCallback, useRef } from 'react'

/** Publie la hauteur du cadre fixe (`--mission-frame`) pour les écrans qui occupent toute la hauteur restante. */
export function useFrameHeight(): (node: HTMLElement | null) => void {
  const observer = useRef<ResizeObserver | null>(null)
  return useCallback((node) => {
    observer.current?.disconnect()
    if (!node) return
    const publish = (): void => node.parentElement?.style.setProperty('--mission-frame', `${node.offsetHeight}px`)
    publish()
    observer.current = new ResizeObserver(publish)
    observer.current.observe(node)
  }, [])
}
