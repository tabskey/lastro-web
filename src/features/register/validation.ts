export type RegisterForm = {
  name: string
  cpf: string
  email: string
  birthDate: string
  monthlyIncome: string
  password: string
}
export type RegisterErrors = Partial<Record<keyof RegisterForm, string>>

export function isValidCpf(input: string): boolean {
  const d = input.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const check = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i)
    return ((sum * 10) % 11) % 10
  }
  return check(9) === Number(d[9]) && check(10) === Number(d[10])
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim())
}

export function passwordError(password: string): string | null {
  const length = [...password.normalize('NFC')].length
  if (length < 15) return 'Senha deve ter no mínimo 15 caracteres.'
  if (length > 128) return 'Senha deve ter no máximo 128 caracteres.'
  return null
}

export function parseBirthDate(input: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input)
  if (!m) return null
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(year, month - 1, day)
  const real = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return real ? `${m[3]}-${m[2]}-${m[1]}` : null
}

export function isAdult(iso: string, today: Date): boolean {
  const pad = (n: number) => String(n).padStart(2, '0')
  const cutoff = `${today.getFullYear() - 18}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  return iso <= cutoff
}

export function parseIncome(input: string): number | null {
  const v = input.replace(/R\$|\s/g, '')
  if (v.includes(',')) {
    // ',' is the decimal separator; dots are only valid as thousands groups of 3
    return /^(\d{1,3}(\.\d{3})*|\d+),\d{1,2}$/.test(v) ? Number(v.replaceAll('.', '').replace(',', '.')) : null
  }
  if (/^\d+$/.test(v) || /^\d+\.\d{1,2}$/.test(v)) return Number(v)
  return /^\d{1,3}(\.\d{3})+$/.test(v) ? Number(v.replaceAll('.', '')) : null
}

export function validateRegister(form: RegisterForm, today: Date): RegisterErrors {
  const errors: RegisterErrors = {}
  if (!form.name.trim()) errors.name = 'Informe seu nome.'
  else if (form.name.trim().length > 200) errors.name = 'Nome deve ter no máximo 200 caracteres.'
  if (!isValidCpf(form.cpf)) errors.cpf = 'CPF inválido.'
  if (!isValidEmail(form.email) || form.email.trim().length > 254) errors.email = 'E-mail inválido.'
  const iso = parseBirthDate(form.birthDate)
  if (!iso) errors.birthDate = 'Data inválida.'
  else if (!isAdult(iso, today)) errors.birthDate = 'É necessário ter 18 anos ou mais.'
  const income = parseIncome(form.monthlyIncome)
  if (income === null || income >= 1e13) errors.monthlyIncome = 'Informe uma renda válida.'
  const pw = passwordError(form.password)
  if (pw) errors.password = pw
  return errors
}
