'use client';

import { Image, Info, X } from 'lucide-react';
import { Avatar, AvatarImage } from '@/atoms/Avatar/Avatar';
import { Button } from '@/atoms/Button/Button';
import { Popover, PopoverContent, PopoverTrigger } from '@/atoms/Popover/Popover';
import { Tag } from '@/atoms/Tag/Tag';

export function ArenaGraphInfo({
  mode,
  open,
  onOpenChange,
  boundary,
}: {
  mode: 'content' | 'people' | 'tags';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  boundary?: HTMLElement | null;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="About this graph"
          title="About this graph"
          data-arena-no-grow
        >
          <Info aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={8}
        collisionBoundary={boundary}
        collisionPadding={16}
        aria-label="About this graph"
        className="mx-0 max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-32px)] space-y-4 overflow-y-auto rounded-xl p-4"
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onOpenChange(false);
        }}
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Explore the graph</h3>
            <Button
              variant="ghost"
              size="icon"
              className="size-6 text-muted-foreground"
              aria-label="Close graph guide"
              onClick={() => onOpenChange(false)}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <p className="text-sm leading-5 text-muted-foreground">
            {mode === 'content'
              ? 'See how people, posts and tags connect.'
              : mode === 'people'
                ? 'Discover friendships and shared profile tags.'
                : 'Discover tags and the people using them.'}
          </p>
        </div>
        <ul
          aria-label="Graph items"
          className="grid auto-cols-fr grid-flow-col items-end gap-3 rounded-lg bg-secondary/50 p-3 text-xs"
        >
          <li className="flex flex-col items-center gap-2">
            <Avatar size="md" aria-hidden="true">
              <AvatarImage src="/images/arena-satoshi.png" alt="" />
            </Avatar>
            People
          </li>
          {mode === 'content' && (
            <li className="flex flex-col items-center gap-2">
              <span
                className="flex size-8 items-center justify-center rounded-full border border-foreground/10 bg-secondary bg-linear-to-br from-foreground/10 to-transparent"
                aria-hidden="true"
              >
                <Image className="size-4" />
              </span>
              Posts
            </li>
          )}
          <li className="flex flex-col items-center gap-2">
            <span className="flex h-8 items-center" aria-hidden="true">
              <Tag name="hiking" count={1} className="pointer-events-none h-7 cursor-default px-2 [&>*]:text-xs" />
            </span>
            Tags
          </li>
        </ul>
        <ul aria-label="Graph connections" className="space-y-3 text-xs leading-5">
          <li className="flex items-center gap-3">
            <span className="w-10 shrink-0 border-t-2 border-brand" aria-hidden="true" />
            <span>
              {mode === 'content' ? 'Tags on posts' : mode === 'people' ? 'Tags on profiles' : 'People who used a tag'}
            </span>
          </li>
          {mode === 'content' && (
            <li className="flex items-center gap-3">
              <span className="w-10 shrink-0 border-t border-muted-foreground" aria-hidden="true" />
              <span>Authors, replies and reposts</span>
            </li>
          )}
          {mode !== 'tags' && (
            <li className="flex items-center gap-3">
              <span className="w-10 shrink-0 border-t-2 border-dashed border-muted-foreground" aria-hidden="true" />
              <span>Friends (following each other)</span>
            </li>
          )}
        </ul>
        <p className="border-t pt-3 text-xs leading-5 text-muted-foreground">
          Select an item for details. Drag the background to move around, use zoom for a closer look.
        </p>
      </PopoverContent>
    </Popover>
  );
}
