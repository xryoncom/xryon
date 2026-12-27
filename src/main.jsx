import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './styles/light.css'
import './styles/desktop-refresh.css'
import './styles/glass-ui.css'
import './styles/mobile-composer.css'
import { initGlass } from './lib/glass'
import { initTheme } from './lib/theme'

initTheme()

initGlass()
ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
