import React from 'react';
import { Icon } from '@/components/icon/Icon';
import type { IconName } from '@/components/icon/icons';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDesktopAppMenu, useDesktopContextMenu } from '@/hooks/useDesktopMenus';
import type { DesktopMenuRows, DesktopMenusAPI } from '@/lib/api/desktop-menus';
import { useI18n } from '@/lib/i18n';

const icons = new Map(Object.entries({
  spellingSuggestion: 'text',
  'app.name': 'openchamber', file: 'file', edit: 'edit', view: 'eye', go: 'compass-3', window: 'window', help: 'question',
  about: 'information', checkForUpdates: 'download-cloud-2', settings: 'settings-3', reloadWebview: 'refresh',
  restart: 'restart', commandPalette: 'command', quit: 'close-circle', quitAndStop: 'stop',
  newWindow: 'window', newSession: 'edit-box', newWorktree: 'worktree', addWorkspace: 'folder-add',
  undo: 'arrow-go-back', redo: 'arrow-go-forward', cut: 'scissors', copy: 'file-copy', paste: 'clipboard',
  selectAll: 'checkbox-multiple', addSelectionToChat: 'chat-forward', pasteAndMatchStyle: 'text',
  reload: 'refresh', forceReload: 'restart', toggleDeveloperTools: 'code-box', toggleRightSidebar: 'layout-right',
  openGitSidebar: 'git-branch', openFilesSidebar: 'folder-open', toggleTerminalDock: 'terminal-box',
  toggleContextPanelExpanded: 'expand-horizontal', lightTheme: 'sun', darkTheme: 'moon', systemTheme: 'computer',
  toggleSessionSidebar: 'panel-left', toggleMemoryDebug: 'cpu', toggleFullScreen: 'fullscreen',
  back: 'arrow-left', forward: 'arrow-right', previousSession: 'arrow-up', nextSession: 'arrow-down',
  previousProject: 'arrow-up-double', nextProject: 'arrow-down-s', minimize: 'subtract',
  zoomIn: 'zoom-in', zoomOut: 'zoom-out', resetZoom: 'focus-3', close: 'close',
  keyboardShortcuts: 'keyboard', showDiagnostics: 'pulse', clearCache: 'delete-bin', reportABug: 'bug',
  suggestFeature: 'lightbulb', joinDiscord: 'discord-fill', searchWithGoogle: 'search', learnSpelling: 'book-open',
  copyImage: 'image', saveImageAs: 'image-download', copyLink: 'link', inspect: 'code', dictionarySuggestions: 'book',
} satisfies Record<string, IconName>));

function MenuIcon({ name }: { name: string }) {
  const icon = icons.get(name);
  return icon ? <Icon name={icon} className="h-4 w-4" /> : null;
}

function MenuRows({ items, select }: { items: DesktopMenuRows; select: (command: number) => void }) {
  return items.map((item, index) => item ? (
    <DropdownMenuItem key={item.command} disabled={!item.enabled} closeOnClick={false} onClick={() => select(item.command)}>
      <MenuIcon name={item.key} />
      <span className="flex-1 truncate">{item.label}</span>
      {item.shortcut && <span dir="ltr" className="ms-4 text-muted-foreground">{item.shortcut}</span>}
    </DropdownMenuItem>
  ) : <DropdownMenuSeparator key={`separator-${index}`} />);
}

export function DesktopAppMenu({ menus, className }: { menus: DesktopMenusAPI; className: string }) {
  const { t } = useI18n();
  const { open, popup, rememberTarget, show, close } = useDesktopAppMenu(menus);
  return (
    <DropdownMenu open={open} onOpenChange={(next, details) => {
      if (next) show();
      else close(null, details.reason === 'escape-key');
    }}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild onPointerDownCapture={rememberTarget} onKeyDownCapture={rememberTarget}>
            <button type="button" aria-label={t('header.actions.openAppMenuAria')} className={className}>
              <Icon name="menu-2" className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent><p>{t('header.actions.openAppMenu')}</p></TooltipContent>
      </Tooltip>
      {popup && (
        <DropdownMenuContent align="start" className="min-w-[200px]" finalFocus={false}>
          {popup.groups.map((group) => (
            <DropdownMenuSub key={group.key}>
              <DropdownMenuSubTrigger>
                <MenuIcon name={group.key} />
                <span className="flex-1 truncate">{group.label}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-[200px]">
                <MenuRows items={group.items} select={close} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}

export function DesktopContextMenu({ menus }: { menus: DesktopMenusAPI }) {
  const { popup, finish } = useDesktopContextMenu(menus);
  if (!popup) return null;
  const anchor = { getBoundingClientRect: () => new DOMRect(popup.x, popup.y, 0, 0) };
  return (
    <DropdownMenu key={popup.id} open modal={false} onOpenChange={(next, details) => {
      if (!next) finish(null, details.reason === 'escape-key');
    }}>
      <DropdownMenuContent anchor={anchor} align="start" sideOffset={2} className="min-w-[200px]" finalFocus={false}>
        <MenuRows items={popup.items} select={finish} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
