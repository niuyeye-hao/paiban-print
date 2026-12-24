import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import SignPage from './components/SignPage.jsx'
import RenderPage from './components/RenderPage.jsx'
import './styles.css'

const params = new URLSearchParams(window.location.search)
const signToken = params.get('sign') || (window.location.pathname.match(/^\/sign\/([^/]+)/) || [])[1] || ''
const signerParam = params.get('signer') || ''
const renderJobId = params.get('render') || ''

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {renderJobId ? (
      <RenderPage jobId={renderJobId} />
    ) : signToken ? (
      <SignPage token={signToken} signerParam={signerParam} />
    ) : (
      <App />
    )}
  </React.StrictMode>,
)
