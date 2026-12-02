import { icons } from '../lib/assets.ts';

export type IconName = keyof typeof icons;

export function Icone({
  name,
  size = 20,
  alt = '',
  className = '',
}: {
  name: IconName;
  size?: number;
  alt?: string;
  className?: string;
}) {
  return (
    <img
      src={icons[name]}
      width={size}
      height={size}
      alt={alt}
      className={`icone ${className}`.trim()}
      aria-hidden={alt ? undefined : true}
      draggable={false}
    />
  );
}
