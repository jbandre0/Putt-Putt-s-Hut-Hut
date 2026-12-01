import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

interface ToastMsg {
  id: number
  text: string
  action?: { label: string; run: () => void | Promise<void> }
}

const ToastContext = createContext<(t: Omit<ToastMsg, 'id'>) => void>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((t: Omit<ToastMsg, 'id'>) => {
    setMsg({ ...t, id: Date.now() })
  }, [])
  useEffect(() => {
    window.clearTimeout(timer.current)
    if (msg) timer.current = window.setTimeout(() => setMsg(null), msg.action ? 6000 : 3000)
    return () => window.clearTimeout(timer.current)
  }, [msg])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" aria-live="polite">
        {msg && (
          <div className="toast" key={msg.id}>
            <span>{msg.text}</span>
            {msg.action && (
              <button
                type="button"
                className="toast-action"
                onClick={async () => {
                  const a = msg.action!
                  setMsg(null)
                  await a.run()
                }}
              >
                {msg.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
