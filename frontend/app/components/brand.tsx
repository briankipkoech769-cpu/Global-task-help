import Image from 'next/image';
import Link from 'next/link';

interface BrandProps {
  width?: number;
  className?: string;
}

export default function Brand({ width = 230, className = '' }: BrandProps) {
  return (
    <Link
      className={`brand-image-link ${className}`.trim()}
      href="/"
      aria-label="Global Task Hub home"
    >
      <Image
        src="/brand/global-task-hub-logo.png"
        alt="Global Task Hub"
        width={width}
        height={Math.round(width * 333 / 1169)}
        sizes={`${width}px`}
      />
    </Link>
  );
}
