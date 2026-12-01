import { useEffect } from 'react'
import Header from './components/Header'
import Identify from './components/Identify'
import Dashboard from './components/Dashboard'
import ModulePage from './components/ModulePage'
import ProgressView from './components/ProgressView'
import Completion from './components/Completion'
import Receipt from './components/Receipt'
import { useStudent } from './state/StudentContext'
import { allComplete } from './storage/types'
import { href, useRoute } from './router'

function Redirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.hash = to
  }, [to])
  return null
}

export default function App() {
  const route = useRoute()
  const { ready, record } = useStudent()

  let body
  if (!ready) {
    body = <div className="p-10 text-center text-sm text-muted">Carregando…</div>
  } else if (!record) {
    body = <Identify />
  } else if (route.name === 'module') {
    body = <ModulePage key={route.id} id={route.id} stage={route.stage} openGuide={route.openGuide} />
  } else if (route.name === 'progress') {
    body = <ProgressView />
  } else if (route.name === 'done' || route.name === 'receipt') {
    if (!allComplete(record)) {
      body = <Redirect to={href.home} />
    } else body = route.name === 'done' ? <Completion /> : record.receiptCode ? <Receipt /> : <Completion />
  } else {
    body = <Dashboard />
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header route={route} />
      <div className="flex-1">{body}</div>
      <footer className="no-print border-t border-line bg-white px-4 py-2.5 text-center text-xs text-muted">
        Laboratório de Funções – Calc · Engenharia de Pesca · Professor Anderson Andrade
      </footer>
    </div>
  )
}
