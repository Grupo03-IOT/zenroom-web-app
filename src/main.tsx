import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { ErrorBoundary } from './app/components/ErrorBoundary'
import { LanguageProvider } from './shared/i18n/i18n'
import './app/styles.css'

createRoot(document.getElementById('root')!).render(<React.StrictMode><LanguageProvider><ErrorBoundary fullPage><App /></ErrorBoundary></LanguageProvider></React.StrictMode>)
