import {
  ChevronDown,
  ChevronRight,
  Maximize,
  Minimize,
  Moon,
  Settings2,
  Sun,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Check,
  Keyboard,
  Columns2,
  Target,
  Menu,
  BookOpen,
  FlaskConical,
  History,
  ListFilter,
  BookOpenText,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { byId, chapters, lessons } from '../lessons'
import { useLab } from '../store'
import { IconButton, Shortcut } from './UI'

export function Header({ menu, onFull }: { menu: () => void; onFull: () => void }) {
  const { lesson, prefs, pref, full, open, navigate } = useLab()
  const home = byId('')
  return (
    <header className="appbar">
      <div className="brand">
        <IconButton icon={Menu} label="Open chapters" className="menu-btn" onClick={menu} />
        <a
          className="brand-home"
          href={'#/' + home.id}
          aria-label="DS Visualized home"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            useLab.setState({ playground: false })
            navigate(home.id)
          }}
        >
          <img src="./logo.svg" alt="" width={32} height={32} />
          <span>
            DS <strong>Visualized</strong>
            <small className="creator-credit">
              Created by <b>Ahmed Seafy</b>
            </small>
          </span>
        </a>
      </div>
      <div className="breadcrumbs">
        {prefs.collapse && (
          <IconButton
            icon={PanelLeftOpen}
            label="Expand sidebar"
            onClick={() => pref({ collapse: false })}
          />
        )}
        <span>{chapters[lesson.chapter].name}</span>
        <ChevronRight size={15} />
        <b>{lesson.name}</b>
      </div>
      <div className="app-actions">
        <button className="search-btn" aria-label="Search topics" onClick={() => open('search')}>
          <Search size={17} />
          <span>Search topics</span>
          <Shortcut>Ctrl K</Shortcut>
        </button>
        <span className="divider" />
        <IconButton
          icon={prefs.light ? Moon : Sun}
          label={prefs.light ? 'Dark mode' : 'Light mode'}
          onClick={() => pref({ light: !prefs.light })}
        />
        <IconButton
          icon={full ? Minimize : Maximize}
          label={full ? 'Exit fullscreen' : 'Fullscreen (F)'}
          onClick={onFull}
        />
        <IconButton icon={Settings2} label="Settings" onClick={() => open('settings')} />
      </div>
    </header>
  )
}
export function Sidebar({ menu, close }: { menu: boolean; close: () => void }) {
  const { lesson, prefs, pref, done, open, navigate, full, review } = useLab()
  const [expanded, expand] = useState([lesson.chapter])
  useEffect(() => {
    expand([lesson.chapter])
  }, [lesson])
  if (full || (prefs.collapse && !menu)) return null
  const pct = Math.round((100 * done.length) / lessons.length)
  return (
    <>
      {menu && <button aria-label="Close chapters" className="scrim" onClick={close} />}
      <aside className={'sidebar ' + (menu ? 'drawer' : '')} aria-label="Topics">
        <div className="side-header">
          <h2 className="eyebrow">Course outline</h2>
          <div className="flex">
            <IconButton
              icon={Search}
              size={16}
              label="Search course"
              onClick={() => {
                close()
                open('search')
              }}
            />
            <IconButton
              icon={PanelLeftClose}
              size={17}
              label="Collapse sidebar"
              onClick={() => (menu ? close() : pref({ collapse: true }))}
            />
          </div>
        </div>
        <nav className="course">
          {chapters.map(({ icon: Icon, name, color }, i) => {
            const active = expanded.includes(i)
            return (
              <div key={name}>
                <button
                  className={'chapter ' + (lesson.chapter === i ? 'current' : '')}
                  aria-expanded={active}
                  onClick={() => expand(active ? expanded.filter((x) => x !== i) : [...expanded, i])}
                >
                  <span className={'chapter-icon ' + color}>
                    <Icon size={18} />
                  </span>
                  {name}
                  {active ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </button>
                {active && (
                  <div className="lesson-links">
                    {lessons
                      .filter((l) => l.chapter === i)
                      .map((l) => (
                        <div className="lesson-nav" key={l.id}>
                          <button
                            aria-current={lesson.id === l.id ? 'page' : undefined}
                            onClick={() => {
                              navigate(l.id)
                              close()
                            }}
                          >
                            <span className={'nav-dot ' + (done.includes(l.id) ? 'completed' : '')}>
                              {done.includes(l.id) && <Check size={10} strokeWidth={3} />}
                            </span>
                            {l.name}
                          </button>
                          {lesson.id === l.id && !review && (
                            <IconButton
                              className="choose-action"
                              icon={ListFilter}
                              size={15}
                              label="Browse lesson operations"
                              onClick={() => {
                                close()
                                open('operations')
                              }}
                            />
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )
          })}
          <div className="tool-links">
            <h2 className="eyebrow">Tools</h2>
            <button
              onClick={() => {
                close()
                open('compare')
              }}
            >
              <Columns2 />
              Compare
            </button>
            <button
              onClick={() => {
                close()
                open('practice')
              }}
            >
              <Target />
              Practice
            </button>
            <button
              onClick={() => {
                close()
                open('history')
              }}
            >
              <History />
              Operation history
            </button>
          </div>
        </nav>
        <div className="sidebar-bottom">
          <div className="progress-info">
            <span>Course progress</span>
            <strong>{pct}%</strong>
          </div>
          <div className="progress-track">
            <div style={{ width: pct + '%' }} />
          </div>
          <span>
            {done.length} of {lessons.length} lessons completed
          </span>
          <button
            className="keyboard"
            onClick={() => {
              close()
              open('shortcuts')
            }}
          >
            <Keyboard size={18} />
            Keyboard shortcuts
          </button>
        </div>
      </aside>
    </>
  )
}
export function Heading() {
  const { lesson, playground, open, review, entry, reviewEntry } = useLab()
  return (
    <div className="heading">
      <div className="title-col">
        <div className="flex items-center gap-2">
          <h1>{review ? lessons.find((l) => l.id === entry.lesson)?.name : lesson.name}</h1>
          {!review && (
            <IconButton
              icon={BookOpenText}
              label="Lesson guide"
              className="guide-btn"
              onClick={() => open('guide')}
            />
          )}
        </div>
        <p>
          {review
            ? 'Replaying a past operation. Your current structure is saved.'
            : playground
              ? 'Edit the starting values or run an operation on the current structure.'
              : lesson.summary}
        </p>
      </div>
      {review ? (
        <button className="primary" onClick={() => reviewEntry()}>
          Back to lesson
        </button>
      ) : (
        <div className="segmented mode-switch">
          <button
            aria-pressed={!playground}
            onClick={() => useLab.setState({ playground: false, tab: 'Explanation' })}
          >
            <BookOpen size={16} />
            Learn
          </button>
          <button aria-pressed={playground} onClick={() => useLab.setState({ playground: true })}>
            <FlaskConical size={16} />
            Playground
          </button>
        </div>
      )}
    </div>
  )
}
