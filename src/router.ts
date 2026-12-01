import { useEffect, useState } from 'react'
import { MODULE_ORDER, type ModuleId } from './content/modules'

export type Tab = 'explicacao' | 'sintaxe' | 'demonstracao' | 'pratica'
export const TABS: Tab[] = ['explicacao', 'sintaxe', 'demonstracao', 'pratica']

export type Route =
  | { name: 'home' }
  | { name: 'module'; id: ModuleId; tab: Tab }
  | { name: 'progress' }
  | { name: 'done' }
  | { name: 'receipt' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'modulo' && MODULE_ORDER.includes(parts[1] as ModuleId)) {
    const tab = TABS.includes(parts[2] as Tab) ? (parts[2] as Tab) : 'explicacao'
    return { name: 'module', id: parts[1] as ModuleId, tab }
  }
  if (parts[0] === 'acompanhamento') return { name: 'progress' }
  if (parts[0] === 'conclusao') return { name: 'done' }
  if (parts[0] === 'comprovante') return { name: 'receipt' }
  return { name: 'home' }
}

export const href = {
  home: '#/',
  module: (id: ModuleId, tab: Tab = 'explicacao') => `#/modulo/${id}/${tab}`,
  progress: '#/acompanhamento',
  done: '#/conclusao',
  receipt: '#/comprovante',
}

export function go(h: string) {
  window.location.hash = h
  window.scrollTo({ top: 0 })
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
