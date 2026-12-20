import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Global Task Hub | Online Tasks & Opportunities',
  description: 'Explore online task opportunities with clear KES 100 registration and KES 80 task-access fees. Review provider terms; earnings are not guaranteed.'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
