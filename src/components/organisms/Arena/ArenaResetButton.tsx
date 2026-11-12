import { RotateCcw } from 'lucide-react';
import { SidebarButton } from '@/atoms/SidebarButton/SidebarButton';
import { Tooltip, TooltipContent, TooltipPortal, TooltipProvider, TooltipTrigger } from '@/atoms/Tooltip/Tooltip';

export function ArenaResetButton({ onReset }: { onReset: () => void }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <SidebarButton
            icon={RotateCcw}
            className="size-8 p-0 text-muted-foreground has-[>svg]:px-0 [&>svg]:text-muted-foreground"
            aria-label="Reset filters"
            onClick={onReset}
          >
            <span className="sr-only">Reset filters</span>
          </SidebarButton>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent variant="accent">Reset filters</TooltipContent>
        </TooltipPortal>
      </Tooltip>
    </TooltipProvider>
  );
}
