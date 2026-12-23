'use client'
import { Children, useEffect, useRef, useState } from 'react'

/** Toont de eerste `step` items en laadt er automatisch meer bij als je naar beneden scrolt. */
export default function LazyList({ children, step = 8 }) {
  const items = Children.toArray(children)
  const [n, setN] = useState(step)
  const end = useRef(null)
  useEffect(() => {
    if (n >= items.length || !end.current) return
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setN((x) => x + step) }, { rootMargin: '400px 0px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [n, items.length, step])
  return (
    <>
      {items.slice(0, n)}
      {n < items.length && <div ref={end} className="small mute" style={{ textAlign: 'center', padding: 16 }}>Meer laden…</div>}
    </>
  )
}
