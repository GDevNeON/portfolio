import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FoundationApp } from './FoundationApp'
import './styles/foundation.css'

const root = createRoot(document.getElementById('foundation-root')!)
const render = (key: number) => root.render(<StrictMode><FoundationApp key={key} /></StrictMode>)
render(0)

if (import.meta.env.DEV) {
  const preview = window as Window & { __foundationRemount?: () => void }
  let revision = 0
  preview.__foundationRemount = () => render(++revision)
  import.meta.hot?.dispose(() => {
    delete preview.__foundationRemount
    root.unmount()
  })
}
