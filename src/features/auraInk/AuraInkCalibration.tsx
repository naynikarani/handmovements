import { X } from 'lucide-react'
import { INK_COLORS, type InkCalibration } from './inkTypes.ts'

interface AuraInkCalibrationProps {
  calibration: InkCalibration
  onChange: (next: InkCalibration) => void
  onClose: () => void
}

export function AuraInkCalibration({
  calibration,
  onChange,
  onClose,
}: AuraInkCalibrationProps) {
  return (
    <aside
      className="aura-ink-popover"
      aria-label="Writing area calibration and ink settings"
    >
      <div className="aura-ink-popover__head">
        <span>Pen & Area Calibration</span>
        <button
          type="button"
          className="aura-tracking-icon-btn"
          onClick={onClose}
          aria-label="Close calibration"
        >
          <X size={12} strokeWidth={1.6} />
        </button>
      </div>

      <div className="aura-ink-popover__field">
        <span className="aura-ink-popover__label">Ink Aura</span>
        <div className="aura-ink-swatches">
          {INK_COLORS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`aura-ink-swatch ${
                calibration.colorId === preset.id ? 'aura-ink-swatch--active' : ''
              }`}
              style={{
                background: preset.color,
                boxShadow: `0 0 12px ${preset.glow}`,
              }}
              title={preset.name}
              aria-label={preset.name}
              onClick={() => onChange({ ...calibration, colorId: preset.id })}
            />
          ))}
        </div>
      </div>

      <label className="aura-ink-popover__field">
        <span className="aura-ink-popover__label">
          <span>Active Area Margin</span>
          <span>{Math.round(calibration.margin * 100)}%</span>
        </span>
        <input
          type="range"
          min={0.04}
          max={0.28}
          step={0.02}
          value={calibration.margin}
          onChange={(e) =>
            onChange({ ...calibration, margin: Number(e.target.value) })
          }
          className="aura-ink-slider"
        />
      </label>

      <label className="aura-ink-popover__field">
        <span className="aura-ink-popover__label">
          <span>Responsiveness</span>
          <span>{Math.round(calibration.sensitivity * 100)}%</span>
        </span>
        <input
          type="range"
          min={0.15}
          max={0.85}
          step={0.05}
          value={calibration.sensitivity}
          onChange={(e) =>
            onChange({ ...calibration, sensitivity: Number(e.target.value) })
          }
          className="aura-ink-slider"
        />
      </label>

      <label className="aura-ink-popover__field">
        <span className="aura-ink-popover__label">
          <span>Stroke Width</span>
          <span>{calibration.strokeWidth.toFixed(1)}px</span>
        </span>
        <input
          type="range"
          min={1.8}
          max={7}
          step={0.2}
          value={calibration.strokeWidth}
          onChange={(e) =>
            onChange({ ...calibration, strokeWidth: Number(e.target.value) })
          }
          className="aura-ink-slider"
        />
      </label>

      <label className="aura-ink-popover__toggle">
        <input
          type="checkbox"
          checked={calibration.showLines}
          onChange={(e) =>
            onChange({ ...calibration, showLines: e.target.checked })
          }
        />
        <span>Show subtle notebook lines</span>
      </label>
    </aside>
  )
}
