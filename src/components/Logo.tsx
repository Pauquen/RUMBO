import { logo } from '../lib/assets.ts';

export function Logo({ alto = 34, className = '' }: { alto?: number; className?: string }) {
  return (
    <img
      src={logo}
      alt="Rumbo"
      height={alto}
      className={`logo ${className}`.trim()}
      draggable={false}
    />
  );
}
