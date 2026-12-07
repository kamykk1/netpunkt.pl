import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
import { initSupabase } from '@/lib/supabase'

const root = document.getElementById('root')

initSupabase().finally(() => {
  ReactDOM.createRoot(root).render(
    <App />
  )
})
