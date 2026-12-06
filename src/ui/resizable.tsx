import { GripVertical } from 'lucide-react';
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels';
import type { PanelImperativeHandle } from 'react-resizable-panels';
import { cn } from '@grove/ui';

const ResizablePanelGroup = ({
  className,
  ...props
}: React.ComponentProps<typeof Group>) => (
  <Group
    className={cn('flex h-full w-full', className)}
    {...props}
  />
);

const ResizablePanel = Panel;

const ResizableHandle = ({
  withHandle,
  className,
  ...props
}: React.ComponentProps<typeof Separator> & { withHandle?: boolean }) => (
  <Separator
    className={cn(
      // Base styles: a vertical 1px-wide column with a wider hover/click area,
      // used by horizontal groups (left/right panels).
      'relative flex shrink-0 items-center justify-center transition-colors',
      'w-px cursor-col-resize bg-[var(--c-b1)]',
      'after:absolute after:inset-y-0 after:left-1/2 after:w-3 after:-translate-x-1/2 focus-visible:outline-none',
      'after:bg-transparent hover:after:bg-[var(--accent-foreground)]/10 data-[state=active]:after:bg-[var(--accent-foreground)]/20',
      // In a vertically-oriented group, the separator is a 1px-tall row, full width,
      // with a tall (h-3 ≈ 12px) hit zone for easy grabbing. Always visible via bg.
      'aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full aria-[orientation=horizontal]:cursor-row-resize aria-[orientation=horizontal]:bg-[var(--c-b1)]',
      'aria-[orientation=horizontal]:flex-col aria-[orientation=horizontal]:justify-center',
      'aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:top-1/2 aria-[orientation=horizontal]:after:h-3 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:-translate-y-1/2 aria-[orientation=horizontal]:after:translate-x-0',
      'aria-[orientation=horizontal]:hover:bg-[var(--c-b2)] aria-[orientation=horizontal]:data-[state=active]:bg-[var(--c-b2)]',
      className
    )}
    {...props}
  >
    {withHandle && (
      <div className="z-10 flex h-4 w-3 items-center justify-center rounded-sm border border-[var(--c-b2)] bg-[var(--sidebar-background)] aria-[orientation=horizontal]:h-3 aria-[orientation=horizontal]:w-4">
        <GripVertical className="h-2.5 w-2.5 text-[var(--c-t5)] aria-[orientation=horizontal]:hidden" />
        <div
          aria-hidden
          className="hidden flex-col items-center justify-center gap-[2px] aria-[orientation=horizontal]:flex"
        >
          <span className="block h-px w-2.5 bg-current" />
          <span className="block h-px w-2.5 bg-current" />
          <span className="block h-px w-2.5 bg-current" />
        </div>
      </div>
    )}
  </Separator>
);

export { ResizablePanelGroup, ResizablePanel, ResizableHandle, usePanelRef };
export type { PanelImperativeHandle };
