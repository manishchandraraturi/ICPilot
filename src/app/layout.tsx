import type { Metadata } from 'next';
import { Urbanist } from 'next/font/google';
import type { ReactNode } from 'react';
import '@/styles/globals.css';

const urbanist = Urbanist({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-urbanist',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ICPilot',
  description: 'AI Go-To-Market Engine',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={urbanist.variable}>
      <body className="page-bg antialiased">{children}</body>
    </html>
  );
}
