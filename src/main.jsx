import React, { Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import {ProfileProvider} from './Profile.jsx'
import './base.css'
import './feed.css'
import './library.css'
import './sheets.css'

const Admin = lazy(() => import('./admin/Admin.jsx'))
const admin = /^\/admin\/?$/.test(location.pathname)
createRoot(document.getElementById('root')).render(
  admin ? <Suspense fallback={<main className="startup">Opening moderation…</main>}><Admin/></Suspense> : <ProfileProvider><App/></ProfileProvider>
)
