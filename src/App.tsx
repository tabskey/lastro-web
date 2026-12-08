import { ThemeToggle } from './components/ThemeToggle'

export default function App() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 bg-surface p-6">
      <header className="flex h-11 items-center justify-between">
        <span className="text-logo font-bold tracking-brand">Lastro</span>
        <ThemeToggle />
      </header>
      <main className="flex flex-col gap-6">
        <h1 className="text-2xl leading-8 font-bold">
          Crédito com chão firme.
        </h1>
        <p className="text-ink-muted">
          Entre para ver sua proposta e seus cartões.
        </p>
      </main>
    </div>
  )
}
