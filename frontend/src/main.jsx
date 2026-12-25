import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ToastProvider } from './context/ToastContext.jsx'
import { FeatureFlagProvider } from './context/FeatureFlagContext.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { initGlobalErrorTracking } from './services/errorTracker.js'

initGlobalErrorTracking()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <FeatureFlagProvider>
          <App />
        </FeatureFlagProvider>
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>,
)
