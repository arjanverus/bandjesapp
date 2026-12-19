import './globals.css'
import RegisterSW from '@/components/RegisterSW'

export const metadata = {
  title: 'BandjesApp',
  description: 'Concerten met de groep',
  appleWebApp: { capable: true, title: 'Bandjes', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' }
}
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f7a4a', viewportFit: 'cover' }

export default function RootLayout({ children }) {
  return (
    <html lang="nl">
      <head>
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body>
        <header className="top"><a href="/">BandjesApp</a><nav><a href="/nieuw">+ Concert</a><a href="/wie">Wie ben ik</a></nav></header>
        <main>{children}</main>
        <RegisterSW />
      </body>
    </html>
  )
}
