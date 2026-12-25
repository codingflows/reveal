import { afterAll, afterEach, beforeEach, expect, test } from 'bun:test';
import { act } from 'react';
import { Window } from 'happy-dom';
import type { DesktopContextPopup, DesktopMenusAPI } from '@/lib/api/desktop-menus';

const dom = new Window({ url: 'http://localhost' });
const globals = new Map<string, PropertyDescriptor | undefined>();
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  Node: dom.Node, Element: dom.Element, HTMLElement: dom.HTMLElement,
  HTMLInputElement: dom.HTMLInputElement, HTMLTextAreaElement: dom.HTMLTextAreaElement,
  HTMLButtonElement: dom.HTMLButtonElement, DOMRect: dom.DOMRect,
  Event: dom.Event, MouseEvent: dom.MouseEvent, PointerEvent: dom.PointerEvent,
  KeyboardEvent: dom.KeyboardEvent, FocusEvent: dom.FocusEvent, CustomEvent: dom.CustomEvent,
  ResizeObserver: dom.ResizeObserver, MutationObserver: dom.MutationObserver,
  getComputedStyle: dom.getComputedStyle.bind(dom), IS_REACT_ACT_ENVIRONMENT: true,
  requestAnimationFrame: dom.requestAnimationFrame.bind(dom),
  cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom),
})) {
  globals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

const { createRoot } = await import('react-dom/client');
const { I18nProvider } = await import('@/lib/i18n');
const { DesktopContextMenu } = await import('./DesktopMenus');
const host = document.createElement('div');
const field = document.createElement('textarea');
document.body.append(host, field);
let root: ReturnType<typeof createRoot>;
let receive: ((popup: DesktopContextPopup) => void) | undefined;
const finished: { id: number; command: number | null; focused: boolean; selection: string }[] = [];
const menus: DesktopMenusAPI = {
  open: async () => { throw new Error('Unexpected application menu'); },
  listen: (handler) => {
    receive = handler;
    return () => { receive = undefined; };
  },
  finish: async (id, command) => {
    const selection = field.value.slice(field.selectionStart, field.selectionEnd);
    finished.push({ id, command, focused: document.activeElement === field, selection });
  },
};

beforeEach(async () => {
  finished.length = 0;
  root = createRoot(host);
  await act(async () => root.render(<I18nProvider><DesktopContextMenu menus={menus} /></I18nProvider>));
  field.value = 'before SELECTED after';
  field.focus();
  field.setSelectionRange(7, 15);
  await act(async () => receive?.({ id: 7, x: 40, y: 20, items: [
    { key: 'copy', label: 'Copy', command: 11, enabled: true },
    null,
    { key: 'paste', label: 'Paste', command: 12, enabled: false },
  ] }));
});

afterEach(async () => {
  await act(async () => root.unmount());
  expect(receive).toBeUndefined();
});

afterAll(async () => {
  await dom.happyDOM.close();
  for (const [name, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

test('disabled rows do nothing and Copy runs once with the original field selection', async () => {
  const [copy, paste] = document.querySelectorAll<HTMLElement>('[role="menuitem"]');
  expect(paste.getAttribute('aria-disabled')).toBe('true');
  await act(async () => paste.click());
  expect(finished).toEqual([]);
  field.setSelectionRange(0, 0);
  await act(async () => copy.focus());
  await act(async () => copy.click());
  expect(finished).toEqual([{ id: 7, command: 11, focused: true, selection: 'SELECTED' }]);
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

test('Escape releases the popup without running a command and returns focus to the field', async () => {
  const menu = document.querySelector<HTMLElement>('[role="menu"]');
  await act(async () => {
    menu?.focus();
    menu?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  expect(finished).toEqual([{ id: 7, command: null, focused: true, selection: 'SELECTED' }]);
  expect(document.querySelector('[role="menu"]')).toBeNull();
});
