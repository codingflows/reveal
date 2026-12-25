import { z } from 'zod';

const request = z.union([
  z.tuple([z.literal('listen'), z.boolean()]),
  z.tuple([z.literal('open'), z.string()]),
  z.tuple([z.literal('finish'), z.int(), z.int().nullable()]),
]);

const displayLabel = (label) => label.replace(/&&|&/g, (marker) => marker === '&&' ? '&' : '');

export function createRendererMenus({ BrowserWindow, Menu, buildAppMenu, isLocalSender }) {
  const documents = new WeakMap();
  let nextId = 0;

  const connect = (window) => {
    const contents = window.webContents;
    const dismiss = () => { document.pending = null; };
    const clear = () => {
      documents.delete(contents);
      window.removeListener('blur', dismiss);
      window.removeListener('closed', clear);
      contents.removeListener('did-navigate', clear);
      contents.removeListener('render-process-gone', clear);
    };
    const document = { frame: contents.mainFrame, clear, pending: null };
    documents.set(contents, document);
    window.on('blur', dismiss);
    window.once('closed', clear);
    contents.once('did-navigate', clear);
    contents.once('render-process-gone', clear);
  };

  const present = (document, menu, point) => {
    const commands = new Map();
    const rows = (items) => items.filter((item) => item.visible).map((item) => {
      if (item.type === 'separator') return null;
      if (item.enabled) commands.set(item.commandId, item);
      return {
        key: item.id,
        command: item.commandId,
        label: displayLabel(item.label),
        enabled: item.enabled,
        shortcut: item.accelerator?.replace(/\b(?:CommandOrControl|CmdOrCtrl|Control)\b/g, 'Ctrl'),
      };
    });
    const id = ++nextId;
    const popup = point
      ? { id, ...point, items: rows(menu.items) }
      : { id, groups: menu.items.filter((group) => group.visible).map((group) => ({
        key: group.id, label: displayLabel(group.label), items: rows(group.submenu.items),
      })) };
    document.pending = { id, commands };
    return popup;
  };

  const invoke = (event, ...args) => {
    const contents = event.sender;
    const window = BrowserWindow.fromWebContents(contents);
    if (!window || window.webContents !== contents || !isLocalSender(contents)
      || !event.senderFrame || event.senderFrame !== contents.mainFrame) {
      throw new Error('Desktop menus require a local app window');
    }
    const [operation, value, command] = request.parse(args);
    const document = documents.get(contents);
    if (operation === 'listen') {
      document?.clear();
      if (value) connect(window);
      return;
    }
    if (operation === 'finish' && command === null) {
      if (document?.pending?.id === value) document.pending = null;
      return;
    }
    if (document?.frame !== event.senderFrame) {
      throw new Error('Desktop menu window is no longer active');
    }
    if (operation === 'open') {
      return present(document, buildAppMenu(value));
    }
    if (!window.isFocused() || document.pending?.id !== value) {
      throw new Error('Desktop menu is no longer open');
    }
    const item = document.pending.commands.get(command);
    if (!item) throw new Error('Unavailable desktop menu command');
    document.pending = null;
    item.click({}, window, contents);
  };

  // external: https://github.com/sindresorhus/electron-context-menu/tree/v5.1.0 menu receives the frame, then updateMenu receives the translated items synchronously.
  let target;
  const contextHooks = {
    menu(_actions, properties, window, suggestions) {
      const contents = window.webContents;
      const document = documents.get(contents);
      target = document && document.frame === properties.frame && document.frame === contents.mainFrame
        && isLocalSender(contents) ? { contents, document, x: properties.x, y: properties.y } : null;
      if (target) {
        for (const suggestion of suggestions) suggestion.id ??= 'spellingSuggestion';
      }
    },
    updateMenu(template) {
      if (!target) return template;
      const { contents, document, x, y } = target;
      target = null;
      if (!template.length) return template;
      const popup = present(document, Menu.buildFromTemplate(template), { x, y });
      contents.send('openchamber:context-menu', popup);
      return [];
    },
  };
  return { invoke, contextHooks };
}
