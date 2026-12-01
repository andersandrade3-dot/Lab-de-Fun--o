import { useEffect, useState } from 'react'
import { MODULE_ORDER, type ModuleId } from './content/modules'

export type Stage = 'guiado' | 'desafio'

export type Route =
  | { name: 'sheet'; id: ModuleId; stage: Stage }
  | { name: 'receipt' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'comprovante' || parts[0] === 'conclusao') return { name: 'receipt' }
  if ((parts[0] === 'planilha' || parts[0] === 'modulo') && MODULE_ORDER.includes(parts[1] as ModuleId)) {
    const sub = parts[2]
    const stage: Stage = sub === 'desafio' || sub === 'pratica' ? 'desafio' : 'guiado'
    return { name: 'sheet', id: parts[1] as ModuleId, stage }
  }
  return { name: 'sheet', id: 'se', stage: 'guiado' }
}

export const href = {
  sheet: (id: ModuleId, stage: Stage = 'guiado') => `#/planilha/${id}/${stage}`,
  receipt: '#/comprovante',
}

export function go(h: string) {
  window.location.hash = h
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
