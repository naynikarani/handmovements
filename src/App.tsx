import { OverlayHUD } from './components/ui/OverlayHUD.tsx'
import { usePointerParallax } from './hooks/usePointerParallax.ts'
import { AuraCanvas } from './scenes/AuraCanvas.tsx'

function App() {
  const pointerRef = usePointerParallax()

  return (
    <main className="aura-shell">
      <AuraCanvas pointerRef={pointerRef} />
      <OverlayHUD />
    </main>
  )
}

export default App
