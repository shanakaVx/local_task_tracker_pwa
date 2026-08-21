import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Asks the browser not to evict the IndexedDB data under storage pressure.
void navigator.storage?.persist?.()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
