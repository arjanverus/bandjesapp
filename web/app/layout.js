import './globals.css'
import { Anton, Inter } from 'next/font/google'
import RegisterSW from '@/components/RegisterSW'

const display = Anton({ weight: '400', subsets: ['latin'], variable: '--f-display' })
const text = Inter({ subsets: ['latin'], variable: '--f-text' })

export const metadata = {
  title: 'BandjesApp',
  description: 'Concerten met de groep',
  appleWebApp: { capable: true, title: 'Bandjes', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' }
}
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0d0716', viewportFit: 'cover' }

export default function RootLayout({ children }) {
  return (
    <html lang="nl" className={`${display.variable} ${text.variable}`}>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body>
        <main>{children}</main>
        <nav className="tabs" aria-label="Menu">
          <a href="/"><span aria-hidden>📡</span>Concert Radar</a>
          <a href="/ik/concerten"><span aria-hidden>🎤</span>Al gezien</a>
          <a href="/nieuw" className="plus"><span aria-hidden>＋</span>Toevoegen</a>
          <a href="/ik"><span aria-hidden>🙋</span>Ik</a>
          <a href="/faq"><span aria-hidden>💬</span>Hulp</a>
        </nav>
        <RegisterSW />
      </body>
    </html>
  )
}
