import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Global Task Hub | Explore Online Tasks',
  description: 'Explore reviews, surveys, and digital tasks with clear KES 100 registration and KES 80 task-access fees. Provider terms apply; earnings are not guaranteed.'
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
