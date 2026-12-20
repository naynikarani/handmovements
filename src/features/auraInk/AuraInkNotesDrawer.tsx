import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { InkNote } from './inkTypes.ts'

interface AuraInkNotesDrawerProps {
  notes: readonly InkNote[]
  activeNoteId: string
  onSelect: (note: InkNote) => void
  onNewBlank: () => void
  onRename: (noteId: string, title: string) => void
  onDelete: (noteId: string) => void
  onClose: () => void
}

function formatDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts)
  } catch {
    return ''
  }
}

export function AuraInkNotesDrawer({
  notes,
  activeNoteId,
  onSelect,
  onNewBlank,
  onRename,
  onDelete,
  onClose,
}: AuraInkNotesDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')

  const startRename = (note: InkNote) => {
    setEditingId(note.id)
    setDraftTitle(note.title)
  }

  const commitRename = (noteId: string) => {
    onRename(noteId, draftTitle)
    setEditingId(null)
  }

  return (
    <aside className="aura-ink-drawer" aria-label="Saved handwritten notes">
      <div className="aura-ink-drawer__head">
        <div>
          <span className="aura-ink-drawer__eyebrow">Archive</span>
          <h2 className="aura-ink-drawer__title">Saved Notes</h2>
        </div>
        <button
          type="button"
          className="aura-tracking-icon-btn"
          onClick={onClose}
          aria-label="Close saved notes"
        >
          <X size={13} strokeWidth={1.6} />
        </button>
      </div>

      <button
        type="button"
        className="aura-ink-drawer__new"
        onClick={onNewBlank}
      >
        <Plus size={13} strokeWidth={1.6} />
        <span>New Blank Note</span>
      </button>

      {notes.length === 0 ? (
        <p className="aura-ink-drawer__empty">
          No saved air-written notes yet. Write with your index finger, then tap
          Save to keep your strokes here.
        </p>
      ) : (
        <ul className="aura-ink-drawer__list">
          {notes.map((note) => {
            const isCurrent = note.id === activeNoteId
            const isEditing = editingId === note.id

            return (
              <li
                key={note.id}
                className={`aura-ink-drawer__item ${
                  isCurrent ? 'aura-ink-drawer__item--active' : ''
                }`}
              >
                {isEditing ? (
                  <div className="aura-ink-drawer__rename-row">
                    <input
                      type="text"
                      className="aura-ink-drawer__input"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(note.id)
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                      autoFocus
                      maxLength={60}
                      aria-label="Rename note"
                    />
                    <button
                      type="button"
                      className="aura-tracking-icon-btn"
                      onClick={() => commitRename(note.id)}
                      aria-label="Confirm rename"
                    >
                      <Check size={12} strokeWidth={1.7} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="aura-ink-drawer__open"
                    onClick={() => onSelect(note)}
                  >
                    <span className="aura-ink-drawer__name">{note.title}</span>
                    <span className="aura-ink-drawer__meta">
                      {note.strokes.length} stroke{note.strokes.length === 1 ? '' : 's'}
                      {note.updatedAt ? ` · ${formatDate(note.updatedAt)}` : ''}
                    </span>
                  </button>
                )}

                {!isEditing && (
                  <div className="aura-ink-drawer__actions">
                    <button
                      type="button"
                      className="aura-tracking-icon-btn"
                      onClick={() => startRename(note)}
                      aria-label={`Rename ${note.title}`}
                    >
                      <Pencil size={11} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="aura-tracking-icon-btn aura-tracking-icon-btn--danger"
                      onClick={() => onDelete(note.id)}
                      aria-label={`Delete ${note.title}`}
                    >
                      <Trash2 size={11} strokeWidth={1.5} />
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}
