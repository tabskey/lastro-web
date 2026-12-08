const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

type Props = { holder: string | null; last4: string; expiry: string; limit: number }

export default function CreditCard({ holder, last4, expiry, limit }: Props) {
  return (
    <article
      aria-label={`Cartão de crédito final ${last4}`}
      className="flex aspect-card w-full max-w-90 flex-col justify-between rounded-lg bg-brand p-6 text-on-brand shadow-card"
    >
      <div className="flex items-start justify-between">
        <span aria-hidden="true" className="h-7.5 w-10 rounded-sm bg-gold" />
        <span className="text-card-brand font-bold tracking-card-brand">Lastro</span>
      </div>
      <p className="font-mono text-card-number font-medium tracking-card-number">{`•••• •••• •••• ${last4}`}</p>
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          {holder && <span className="truncate text-label leading-4.5 font-medium tracking-card-name uppercase">{holder}</span>}
          <span className="text-label leading-4.5 font-medium">{`Validade ${expiry}`}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-label leading-4.5 font-medium">Limite</span>
          <span className="text-card-limit font-semibold tabular-nums">{brl.format(limit)}</span>
        </div>
      </div>
    </article>
  )
}
