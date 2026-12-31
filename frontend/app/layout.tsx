import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Global Task Hub | Explore Online Tasks',
  description: 'Explore online tasks, reviews, surveys, and digital activities with Global Task Hub. Task availability, approval, and rewards depend on providers.'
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
