/// <reference types="vite/client" />

declare module 'lucide-react' {
  import type { ForwardRefExoticComponent, SVGProps } from 'react';
  type LucideIcon = ForwardRefExoticComponent<SVGProps<SVGSVGElement> & { size?: number | string }>;
  export const AlertTriangle: LucideIcon;
  export const ArrowRight: LucideIcon;
  export const Download: LucideIcon;
  export const Factory: LucideIcon;
  export const Github: LucideIcon;
  export const Package: LucideIcon;
  export const Pause: LucideIcon;
  export const Play: LucideIcon;
  export const RotateCcw: LucideIcon;
  export const Shuffle: LucideIcon;
  export const Store: LucideIcon;
  export const Truck: LucideIcon;
}
