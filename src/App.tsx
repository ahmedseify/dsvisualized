import { useEffect, useState } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import { Minimize } from 'lucide-react'
import { Analytics } from '@vercel/analytics/react'
import { useLab } from './store'
import { Header, Sidebar, Heading } from './components/Navigation'
import { Dialogs } from './components/Dialogs'
import { Challenge } from './components/Activities'
import { Toolbar, Playback } from './components/Controls'
import { Canvas } from './components/Canvas'
import { Inspector } from './components/Inspector'
import { IconButton } from './components/UI'
import { byId } from './lessons'

function switchView() {
  const { full } = useLab.getState()
  useLab.setState({ full: !full })
  if (full && document.fullscreenElement) document.exitFullscreen().catch(() => {})
  else if (!full && document.fullscreenEnabled)
    document.documentElement.requestFullscreen().catch(() => {})
}
export default function App() {
  const { prefs, trace, entry, cursor, lesson, full, modal } = useLab()
  const [menu, show] = useState(false)
  useEffect(() => {
    const onRoute = () => {
      const l = byId(location.hash.slice(2))
      if (l.id !== useLab.getState().lesson.id) useLab.getState().navigate(l.id)
    }
    const fullscreen = () => {
      if (!document.fullscreenElement) useLab.setState({ full: false })
    }
    const onKey = (e: KeyboardEvent) => {
      const w = useLab.getState()
      if (w.modal) return
      if (e.key === 'Escape') {
        if (menu) show(false)
        else if (w.full) switchView()
        return
      }
      if ((e.target as Element)?.closest('input,textarea,select,[contenteditable=true]') || e.altKey)
        return
      const ctrl = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase()
      if (ctrl && k === 'k') {
        show(false)
        w.open('search')
      } else if (ctrl && (k === 'y' || k === 'z') && !w.review) w.undo(k === 'y' || e.shiftKey)
      else if (ctrl || menu) return
      else if (k === ' ') {
        if (!e.repeat) w.toggle()
      } else if (k === 'arrowright') w.seek(w.cursor + 1)
      else if (k === 'arrowleft') w.seek(w.cursor - 1)
      else if (k === 'r') w.toggle(true)
      else if (k === 'f' && !e.repeat) switchView()
      else return
      e.preventDefault()
    }
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', fullscreen)
    return () => {
      window.removeEventListener('hashchange', onRoute)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', fullscreen)
    }
  }, [menu])
  useEffect(() => {
    if (!full && document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [full])
  useEffect(() => {
    document.title = lesson.name + ' · DS Visualized'
  }, [lesson])
  return (
    <MotionConfig reducedMotion={prefs.reduced ? 'always' : 'user'}>
      <div
        className={
          'app ' +
          (prefs.light ? 'light ' : '') +
          (full ? 'fullscreen ' : '') +
          (prefs.reduced ? 'reduce' : '')
        }
      >
        {!full && <Header menu={() => show(true)} onFull={switchView} />}
        <div className="shell">
          <Sidebar menu={menu} close={() => show(false)} />
          <main inert={menu || !!modal}>
            {!full && <Heading />}
            <Challenge />
            <motion.div
              className="workspace"
              key={lesson.id}
              initial={prefs.reduced ? false : { opacity: 0.5 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.22 }}
            >
              <section className="stage panel" aria-label="Visualization">
                {full && (
                  <IconButton
                    label="Exit fullscreen"
                    className="exit-full"
                    icon={Minimize}
                    onClick={switchView}
                  />
                )}
                <Toolbar />
                <Canvas key={entry.lesson} step={trace.steps[cursor]} entry={entry} />
                <Playback />
              </section>
              {!full && <Inspector />}
            </motion.div>
          </main>
        </div>
        <Dialogs />
      </div>
      <Analytics />
    </MotionConfig>
  )
}
