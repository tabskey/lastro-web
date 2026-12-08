var t
try {
  t = localStorage.getItem('lastro-theme')
} catch (e) {}
try {
  if (t !== 'light' && t !== 'dark')
    t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  var r = document.documentElement
  r.classList.toggle('dark', t === 'dark')
  r.style.colorScheme = t
} catch (e) {}
