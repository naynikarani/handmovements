import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Eraser,
  Pause,
  PenTool,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useAuraStore } from '../../store/useAuraStore.ts'
import { AuraInkCalibration } from './AuraInkCalibration.tsx'
import {
  AuraInkCanvas,
  type AuraInkCanvasHandle,
} from './AuraInkCanvas.tsx'
import { AuraInkNotesDrawer } from './AuraInkNotesDrawer.tsx'
import {
  createBlankNote,
  deleteSavedNote,
  loadCalibration,
  loadSavedNotes,
  persistCalibration,
  renameSavedNote,
  upsertNote,
} from './inkStorage.ts'
import {
  INK_MODE_LABELS,
  type InkCalibration,
  type InkLiveHudState,
  type InkNote,
  type InkToolOverride,
} from './inkTypes.ts'

const INITIAL_HUD: InkLiveHudState = {
  mode: 'lost',
  cameraActive: false,
  handDetected: false,
  isWritingSession: true,
  strokeCount: 0,
  twoHandZoom: 1,
}

export function AuraInkView() {
  const closeInk = useAuraStore((s) => s.closeInk)
  const canvasHandleRef = useRef<AuraInkCanvasHandle | null>(null)

  const [calibration, setCalibration] = useState<InkCalibration>(() =>
    loadCalibration(),
  )
  const calibrationRef = useRef<InkCalibration>(calibration)

  const [isWritingSession, setIsWritingSession] = useState(true)
  const isWritingSessionRef = useRef(true)

  const [toolOverride, setToolOverride] = useState<InkToolOverride>('auto')
  const toolOverrideRef = useRef<InkToolOverride>('auto')

  const [savedNotes, setSavedNotes] = useState<InkNote[]>(() =>
    loadSavedNotes(),
  )
  const [activeNote, setActiveNote] = useState<InkNote>(() => createBlankNote())
  const [noteTitle, setNoteTitle] = useState(activeNote.title)
  const [hud, setHud] = useState<InkLiveHudState>(INITIAL_HUD)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [calOpen, setCalOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null)

  useEffect(() => {
    calibrationRef.current = calibration
    persistCalibration(calibration)
  }, [calibration])

  useEffect(() => {
    isWritingSessionRef.current = isWritingSession
  }, [isWritingSession])

  useEffect(() => {
    toolOverrideRef.current = toolOverride
  }, [toolOverride])

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmClear) {
          setConfirmClear(false)
        } else if (calOpen) {
          setCalOpen(false)
        } else if (drawerOpen) {
          setDrawerOpen(false)
        } else {
          closeInk()
        }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [closeInk, confirmClear, calOpen, drawerOpen])

  const handleHudUpdate = useCallback((next: InkLiveHudState) => {
    setHud((prev) => {
      if (
        prev.mode === next.mode &&
        prev.cameraActive === next.cameraActive &&
        prev.handDetected === next.handDetected &&
        prev.isWritingSession === next.isWritingSession &&
        prev.strokeCount === next.strokeCount
      ) {
        return prev
      }
      return next
    })
  }, [])

  const flashSaveStatus = (msg: string) => {
    setSaveFeedback(msg)
    window.setTimeout(() => {
      setSaveFeedback((cur) => (cur === msg ? null : cur))
    }, 1800)
  }

  const handleSave = () => {
    const strokes = canvasHandleRef.current?.getStrokes() ?? []
    const toSave: InkNote = {
      ...activeNote,
      title: noteTitle.trim() || 'Untitled Ink Note',
      strokes,
      updatedAt: Date.now(),
    }
    const updatedList = upsertNote(toSave)
    setActiveNote(toSave)
    setNoteTitle(toSave.title)
    setSavedNotes(updatedList)
    flashSaveStatus('Saved locally')
  }

  const handleNewBlank = () => {
    const fresh = createBlankNote()
    setActiveNote(fresh)
    setNoteTitle(fresh.title)
    canvasHandleRef.current?.loadStrokes([])
    setDrawerOpen(false)
    setConfirmClear(false)
  }

  const handleSelectNote = (note: InkNote) => {
    setActiveNote(note)
    setNoteTitle(note.title)
    canvasHandleRef.current?.loadStrokes(note.strokes)
    setDrawerOpen(false)
    setConfirmClear(false)
  }

  const handleRenameNote = (noteId: string, title: string) => {
    const next = renameSavedNote(noteId, title)
    setSavedNotes(next)
    if (noteId === activeNote.id) {
      const cleaned = title.trim() || 'Untitled Ink Note'
      setNoteTitle(cleaned)
      setActiveNote((prev) => ({ ...prev, title: cleaned }))
    }
  }

  const handleDeleteNote = (noteId: string) => {
    const next = deleteSavedNote(noteId)
    setSavedNotes(next)
    if (noteId === activeNote.id) {
      handleNewBlank()
    }
  }

  const handleUndo = () => {
    canvasHandleRef.current?.undo()
  }

  const handleConfirmClear = () => {
    canvasHandleRef.current?.clear()
    setConfirmClear(false)
  }

  return (
    <section
      className="aura-ink-view"
      aria-label="AURA INK — Write Beyond Touch"
    >
      {/* Full-screen midnight navy & violet atmospheric backdrop */}
      <div className="aura-ink-backdrop" aria-hidden="true" />

      {/* Live real-time glowing ink canvas */}
      <AuraInkCanvas
        handleRef={canvasHandleRef}
        calibrationRef={calibrationRef}
        isWritingSessionRef={isWritingSessionRef}
        toolOverrideRef={toolOverrideRef}
        onHudUpdate={handleHudUpdate}
      />

      {/* Top-left navigation + live compact indicator */}
      <div className="aura-ink-topbar-left">
        <button
          type="button"
          className="aura-world-hud__back"
          onClick={closeInk}
          aria-label="Back to Universe"
        >
          <ArrowLeft size={14} strokeWidth={1.5} />
          <span>Universe</span>
        </button>

        <div className="aura-ink-status" role="status" aria-live="polite">
          <span
            className={`aura-ink-status__dot aura-ink-status__dot--${
              !hud.cameraActive ? 'off' : hud.mode
            }`}
          />
          <span>
            {!hud.cameraActive
              ? 'Activate Camera to Write'
              : INK_MODE_LABELS[hud.mode]}
          </span>
        </div>
      </div>

      {/* Top-center editorial header + optional note title */}
      <header className="aura-ink-header">
        <span className="aura-ink-header__eyebrow">Write Beyond Touch</span>
        <h1 className="aura-ink-header__title">AURA INK</h1>
        <input
          type="text"
          className="aura-ink-title-input"
          value={noteTitle}
          onChange={(e) => setNoteTitle(e.target.value)}
          placeholder="Optional note title…"
          maxLength={60}
          aria-label="Note title"
        />
      </header>

      {/* Subtle onboarding whisper when camera isn't on or canvas is blank */}
      {!hud.cameraActive && hud.strokeCount === 0 && (
        <div className="aura-ink-empty-hint" aria-live="polite">
          <p className="aura-ink-empty-hint__line">
            Your index finger is the pen.
          </p>
          <p className="aura-ink-empty-hint__sub">
            Click <strong>Activate Hand Tracking</strong> in the top-right corner
            to write in the air with glowing ink.
          </p>
        </div>
      )}

      {hud.cameraActive && !hud.handDetected && hud.strokeCount === 0 && (
        <div className="aura-ink-empty-hint">
          <p className="aura-ink-empty-hint__line">
            Raise your index finger to begin writing.
          </p>
          <p className="aura-ink-empty-hint__sub">
            Extend index to draw · Fold to lift · Open palm to pause · Pinch to erase
          </p>
        </div>
      )}

      {/* Save toast */}
      {saveFeedback && (
        <div className="aura-ink-saved-toast" role="status">
          {saveFeedback}
        </div>
      )}

      {/* Clear confirmation popover */}
      {confirmClear && (
        <div className="aura-ink-confirm" role="alertdialog" aria-label="Clear canvas confirmation">
          <span>Clear all strokes on this page?</span>
          <div className="aura-ink-confirm__actions">
            <button
              type="button"
              className="aura-ink-btn"
              onClick={() => setConfirmClear(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="aura-ink-btn aura-ink-btn--danger"
              onClick={handleConfirmClear}
            >
              Clear Page
            </button>
          </div>
        </div>
      )}

      {/* Minimal floating bottom toolbar */}
      <nav className="aura-ink-toolbar" aria-label="Aura Ink controls">
        <button
          type="button"
          className={`aura-ink-btn ${
            isWritingSession ? 'aura-ink-btn--active' : ''
          }`}
          onClick={() => {
            setIsWritingSession((prev) => !prev)
            setToolOverride('auto')
          }}
        >
          {isWritingSession ? (
            <Pause size={13} strokeWidth={1.6} />
          ) : (
            <PenTool size={13} strokeWidth={1.6} />
          )}
          <span>{isWritingSession ? 'Writing On' : 'Start Writing'}</span>
        </button>

        <button
          type="button"
          className="aura-ink-btn"
          onClick={handleUndo}
          title="Undo last stroke"
        >
          <Undo2 size={13} strokeWidth={1.6} />
          <span>Undo</span>
        </button>

        <button
          type="button"
          className={`aura-ink-btn ${
            toolOverride === 'erase' ? 'aura-ink-btn--danger' : ''
          }`}
          onClick={() =>
            setToolOverride((t) => (t === 'erase' ? 'auto' : 'erase'))
          }
          title="Toggle eraser (or pinch fingers)"
        >
          <Eraser size={13} strokeWidth={1.6} />
          <span>Eraser</span>
        </button>

        <button
          type="button"
          className="aura-ink-btn"
          onClick={() => setConfirmClear(true)}
          title="Clear canvas"
        >
          <Trash2 size={13} strokeWidth={1.6} />
          <span>Clear</span>
        </button>

        <button
          type="button"
          className="aura-ink-btn"
          onClick={handleSave}
          title="Save handwritten note locally"
        >
          <Save size={13} strokeWidth={1.6} />
          <span>Save</span>
        </button>

        <button
          type="button"
          className={`aura-ink-btn ${drawerOpen ? 'aura-ink-btn--active' : ''}`}
          onClick={() => {
            setDrawerOpen((o) => !o)
            setCalOpen(false)
          }}
        >
          <BookOpen size={13} strokeWidth={1.6} />
          <span>Saved Notes</span>
        </button>

        <button
          type="button"
          className={`aura-ink-btn ${calOpen ? 'aura-ink-btn--active' : ''}`}
          onClick={() => {
            setCalOpen((o) => !o)
            setDrawerOpen(false)
          }}
          title="Calibrate writing area & pen"
          aria-label="Calibrate writing area and pen"
        >
          <SlidersHorizontal size={13} strokeWidth={1.6} />
        </button>
      </nav>

      {/* Slide-in Saved Notes drawer */}
      {drawerOpen && (
        <AuraInkNotesDrawer
          notes={savedNotes}
          activeNoteId={activeNote.id}
          onSelect={handleSelectNote}
          onNewBlank={handleNewBlank}
          onRename={handleRenameNote}
          onDelete={handleDeleteNote}
          onClose={() => setDrawerOpen(false)}
        />
      )}

      {/* Calibration & Ink popover */}
      {calOpen && (
        <AuraInkCalibration
          calibration={calibration}
          onChange={setCalibration}
          onClose={() => setCalOpen(false)}
        />
      )}
    </section>
  )
}
