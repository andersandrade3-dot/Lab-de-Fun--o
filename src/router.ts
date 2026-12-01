import { useEffect, useState } from 'react'
import { MODULE_ORDER, type ModuleId } from './content/modules'

export type Stage = 'demonstracao' | 'pratica'
export const STAGES: Stage[] = ['demonstracao', 'pratica']

export type Route =
  | { name: 'home' }
  | { name: 'module'; id: ModuleId; stage: Stage; openGuide?: boolean }
  | { name: 'progress' }
  | { name: 'done' }
  | { name: 'receipt' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'modulo' && MODULE_ORDER.includes(parts[1] as ModuleId)) {
    const sub = parts[2]
    if (sub === 'pratica') return { name: 'module', id: parts[1] as ModuleId, stage: 'pratica' }
    if (sub === 'explicacao' || sub === 'sintaxe') {
      return { name: 'module', id: parts[1] as ModuleId, stage: 'demonstracao', openGuide: true }
    }
    return { name: 'module', id: parts[1] as ModuleId, stage: 'demonstracao' }
  }
  if (parts[0] === 'acompanhamento') return { name: 'progress' }
  if (parts[0] === 'conclusao') return { name: 'done' }
  if (parts[0] === 'comprovante') return { name: 'receipt' }
  return { name: 'home' }
}

export const href = {
  home: '#/',
  module: (id: ModuleId, stage: Stage = 'demonstracao') => `#/modulo/${id}/${stage}`,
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
