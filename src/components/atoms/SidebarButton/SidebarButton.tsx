import { forwardRef } from 'react';
import { Slot } from 'radix-ui';
import { cn } from '@/libs/utils/utils';
import { Button } from '../Button/Button';
import type { SidebarButtonProps } from './SidebarButton.types';

export const SidebarButton = forwardRef<HTMLButtonElement, SidebarButtonProps>(
  ({ icon: Icon, children, className, asChild = false, ...props }, ref) => (
    <Button
      ref={ref}
      asChild={asChild}
      variant="dark-outline"
      size="sm"
      className={cn('w-full border-border bg-glass text-xs font-bold', className)}
      {...props}
    >
      <Icon className="size-4" />
      <Slot.Slottable>{children}</Slot.Slottable>
    </Button>
  ),
);
SidebarButton.displayName = 'SidebarButton';
