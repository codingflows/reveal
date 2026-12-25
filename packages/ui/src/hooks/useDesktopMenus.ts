import React from 'react';
import { flushSync } from 'react-dom';
import { toast } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import type { DesktopAppPopup, DesktopContextPopup, DesktopMenusAPI } from '@/lib/api/desktop-menus';

function captureTarget() {
  const element = document.activeElement;
  const selection = window.getSelection();
  const editing = element instanceof HTMLElement && element.isContentEditable;
  const range = selection?.rangeCount && (editing || !selection.isCollapsed) ? selection.getRangeAt(0).cloneRange() : null;
  const field = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element : null;
  const start = field?.selectionStart;
  const end = field?.selectionEnd;
  const direction = field?.selectionDirection;
  return () => {
    if (element instanceof HTMLElement && element.isConnected) element.focus({ preventScroll: true });
    if (field && start != null && end != null) {
      field.setSelectionRange(start, end, direction ?? undefined);
    } else if (selection && range?.commonAncestorContainer.isConnected) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };
}

function useMenuError() {
  const { t } = useI18n();
  return React.useCallback((error: Error) => {
    console.error('[desktop-menu]', error);
    toast.error(t('header.actions.openAppMenu'), { description: t('common.unavailable') });
  }, [t]);
}

function usePopup<T extends DesktopAppPopup | DesktopContextPopup>(menus: DesktopMenusAPI) {
  const [popup, setPopup] = React.useState<T | null>(null);
  const target = React.useRef<ReturnType<typeof captureTarget> | null>(null);
  const onError = useMenuError();
  const rememberTarget = React.useCallback(() => { target.current = captureTarget(); }, []);
  const finish = (command: number | null, restore = true) => {
    if (!popup) return;
    const restoreTarget = target.current;
    target.current = null;
    flushSync(() => setPopup(null));
    queueMicrotask(() => {
      if (restore) restoreTarget?.();
      void menus.finish(popup.id, command).catch(onError);
    });
  };
  return { popup, setPopup, rememberTarget, finish, onError };
}

export function useDesktopContextMenu(menus: DesktopMenusAPI) {
  const { popup, setPopup, rememberTarget, finish, onError } = usePopup<DesktopContextPopup>(menus);
  React.useEffect(() => menus.listen((menu) => {
    rememberTarget();
    setPopup(menu);
  }, onError), [menus, onError, rememberTarget, setPopup]);
  return { popup, finish };
}

export function useDesktopAppMenu(menus: DesktopMenusAPI) {
  const { locale } = useI18n();
  const { popup, setPopup, rememberTarget, finish, onError } = usePopup<DesktopAppPopup>(menus);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void menus.open(locale).then((menu) => {
      if (cancelled) void menus.finish(menu.id, null).catch(onError);
      else setPopup(menu);
    }, (error: Error) => {
      if (!cancelled) setOpen(false);
      onError(error);
    });
    return () => { cancelled = true; };
  }, [locale, menus, onError, open, setPopup]);
  const close = (command: number | null, restore = true) => {
    setOpen(false);
    finish(command, restore);
  };
  return { open, popup, rememberTarget, show: () => setOpen(true), close };
}
