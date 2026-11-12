import type { ComponentType } from 'react';

export interface SidebarButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ComponentType<{ className?: string }>;
  children: React.ReactNode;
  /** Render the single child (e.g. a link) with the button's styles, the icon placed inside it. */
  asChild?: boolean;
}
