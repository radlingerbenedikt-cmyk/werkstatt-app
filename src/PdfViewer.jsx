import { Suspense, lazy } from 'react'

// Der PDF-Baustein ist groß und wird erst beim Ansehen geladen
const Ansicht = lazy(() => import('./PdfAnsicht'))
export default function PdfViewer(props) {
  return <Suspense fallback={<div className="laden" role="status">Lade PDF …</div>}><Ansicht {...props} /></Suspense>
}
