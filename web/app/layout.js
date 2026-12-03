import './globals.css'

export const metadata = { title: 'BandjesApp', description: 'Concerten met de groep' }
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f7a4a' }

export default function RootLayout({ children }) {
  return (
    <html lang="nl">
      <body>
        <header className="top"><a href="/">BandjesApp</a><nav><a href="/nieuw">+ Concert</a><a href="/wie">Wie ben ik</a></nav></header>
        <main>{children}</main>
      </body>
    </html>
  )
}
