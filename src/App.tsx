import { useEffect, useState } from 'react'
import { useStudent } from './state/StudentContext'
import { allComplete } from './storage/types'
import { href, useRoute } from './router'
import LoginScreen from './ui/LoginScreen'
import WelcomeModal from './ui/WelcomeModal'
import WorkbookShell from './ui/WorkbookShell'
import CompletionReceipt from './ui/CompletionReceipt'

const WELCOME_SEEN_KEY = 'lfc:v2:welcome:'

function Redirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.hash = to
  }, [to])
  return null
}

export default function App() {
  const route = useRoute()
  const { ready, record } = useStudent()
  const [welcomeOpen, setWelcomeOpen] = useState(false)

  // Ao abrir pela primeira vez com este estudante (ou logo após login), exibe o popup sobre a planilha
  const handleEntered = () => {
    setWelcomeOpen(true)
    window.location.hash = href.sheet('se', 'guiado')
  }

  useEffect(() => {
    if (!record) return
    try {
      const key = WELCOME_SEEN_KEY + record.id
      if (!localStorage.getItem(key)) {
        setWelcomeOpen(true)
      }
    } catch {
      /* ignora */
    }
  }, [record])

  const closeWelcome = () => {
    setWelcomeOpen(false)
    if (record) {
      try {
        localStorage.setItem(WELCOME_SEEN_KEY + record.id, '1')
      } catch {
        /* ignora */
      }
    }
  }

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center bg-surface text-sm font-medium text-muted">
        Carregando planilha…
      </div>
    )
  }

  if (!record) {
    return <LoginScreen onEntered={handleEntered} />
  }

  if (route.name === 'receipt') {
    if (!allComplete(record)) return <Redirect to={href.sheet('se', 'guiado')} />
    return <CompletionReceipt />
  }

  return (
    <>
      <WorkbookShell
        key={`${route.id}-${route.stage}`}
        id={route.id}
        stage={route.stage}
        onOpenWelcome={() => setWelcomeOpen(true)}
      />
      {welcomeOpen && <WelcomeModal studentName={record.name} onClose={closeWelcome} />}
    </>
  )
}
