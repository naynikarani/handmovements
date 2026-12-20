import type { InkCalibration, InkNote, InkStroke } from './inkTypes.ts'
import { DEFAULT_CALIBRATION } from './inkTypes.ts'

const NOTES_STORAGE_KEY = 'project-aura:ink-notes:v1'
const CALIBRATION_STORAGE_KEY = 'project-aura:ink-calibration:v1'

export function createNoteId(): string {
  return `ink-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function createBlankNote(title = 'Untitled Ink Note'): InkNote {
  const now = Date.now()
  return {
    id: createNoteId(),
    title,
    createdAt: now,
    updatedAt: now,
    strokes: [],
  }
}

function isValidStrokeArray(value: unknown): value is InkStroke[] {
  if (!Array.isArray(value)) return false
  return value.every(
    (s) =>
      s &&
      typeof s === 'object' &&
      typeof (s as InkStroke).id === 'string' &&
      typeof (s as InkStroke).color === 'string' &&
      typeof (s as InkStroke).width === 'number' &&
      Array.isArray((s as InkStroke).points),
  )
}

export function loadSavedNotes(): InkNote[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (n): n is InkNote =>
          n &&
          typeof n === 'object' &&
          typeof (n as InkNote).id === 'string' &&
          typeof (n as InkNote).title === 'string' &&
          typeof (n as InkNote).updatedAt === 'number' &&
          isValidStrokeArray((n as InkNote).strokes),
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

export function persistNotes(notes: readonly InkNote[]): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes))
    return true
  } catch {
    return false
  }
}

export function upsertNote(note: InkNote): InkNote[] {
  const existing = loadSavedNotes()
  const idx = existing.findIndex((item) => item.id === note.id)
  const updated: InkNote = {
    ...note,
    title: note.title.trim() || 'Untitled Ink Note',
    updatedAt: Date.now(),
  }
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? updated : item))
      : [updated, ...existing]
  next.sort((a, b) => b.updatedAt - a.updatedAt)
  persistNotes(next)
  return next
}

export function deleteSavedNote(noteId: string): InkNote[] {
  const next = loadSavedNotes().filter((n) => n.id !== noteId)
  persistNotes(next)
  return next
}

export function renameSavedNote(noteId: string, newTitle: string): InkNote[] {
  const trimmed = newTitle.trim() || 'Untitled Ink Note'
  const next = loadSavedNotes().map((n) =>
    n.id === noteId ? { ...n, title: trimmed, updatedAt: Date.now() } : n,
  )
  persistNotes(next)
  return next
}

export function loadCalibration(): InkCalibration {
  if (typeof window === 'undefined') return { ...DEFAULT_CALIBRATION }
  try {
    const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_CALIBRATION }
    const parsed = JSON.parse(raw) as Partial<InkCalibration>
    return {
      margin:
        typeof parsed.margin === 'number'
          ? Math.min(0.28, Math.max(0.04, parsed.margin))
          : DEFAULT_CALIBRATION.margin,
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? Math.min(0.85, Math.max(0.15, parsed.sensitivity))
          : DEFAULT_CALIBRATION.sensitivity,
      strokeWidth:
        typeof parsed.strokeWidth === 'number'
          ? Math.min(7, Math.max(1.8, parsed.strokeWidth))
          : DEFAULT_CALIBRATION.strokeWidth,
      colorId:
        typeof parsed.colorId === 'string'
          ? parsed.colorId
          : DEFAULT_CALIBRATION.colorId,
      showLines:
        typeof parsed.showLines === 'boolean'
          ? parsed.showLines
          : DEFAULT_CALIBRATION.showLines,
    }
  } catch {
    return { ...DEFAULT_CALIBRATION }
  }
}

export function persistCalibration(cal: InkCalibration): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(cal))
  } catch {
    // ignore storage quota errors
  }
}
