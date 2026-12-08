import { ThemeToggle } from './components/ThemeToggle'

export default function App() {
  return (
    <>
      <header className="border-b border-line bg-surface-raised">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <h1 className="text-xl font-bold">Lastro</h1>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <p className="text-ink-muted">
          Crédito com clareza: você acompanha cada passo do seu pedido por aqui.
        </p>
      </main>
    </>
  )
}
