import './styles.css'
import type { ReactNode } from 'react'
export const metadata = { title: 'Wise Maestro License Manager', description: 'Manage Wise Maestro licenses' }
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
