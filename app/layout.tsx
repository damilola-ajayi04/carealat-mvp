import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'CareAlat – Family Care Coordination',
  description: 'Simple task logging and visibility for family care.',
  viewport: 'width=device-width, initial-scale=1, maximum-scale=1',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
