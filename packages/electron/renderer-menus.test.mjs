import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createRendererMenus } from './renderer-menus.mjs';
import { menuLabel } from './menu-locales.mjs';

function fixture() {
  const windows = new Map();
  const clicks = [];
  const items = [
    { id: 'copy', commandId: 1, visible: true, enabled: true, label: '&Copy A&&B', accelerator: 'CommandOrControl+C',
      click: (_event, window, contents) => clicks.push([window, contents]) },
    { id: 'quit', visible: false, commandId: 2, enabled: true },
    { type: 'separator', visible: true },
    { id: 'paste', commandId: 3, visible: true, enabled: false, label: '&Paste' },
  ];
  const { invoke, contextHooks } = createRendererMenus({
    BrowserWindow: { fromWebContents: (contents) => windows.get(contents) },
    Menu: { buildFromTemplate: (template) => ({ items: template }) },
    buildAppMenu: (locale) => ({
      items: [{ id: 'edit', label: menuLabel(locale, 'edit'), visible: true, submenu: { items } }],
    }),
    isLocalSender: (contents) => contents.local,
  });
  function createWindow() {
    const messages = [];
    const sender = Object.assign(new EventEmitter(), {
      local: true, mainFrame: {}, send: (channel, popup) => messages.push({ channel, popup }),
    });
    const window = Object.assign(new EventEmitter(), { webContents: sender, isFocused: () => true });
    windows.set(sender, window);
    const event = { sender, senderFrame: sender.mainFrame };
    const call = (...args) => invoke(event, ...args);
    const rightClick = (frame = sender.mainFrame, suggestions = []) => {
      contextHooks.menu({}, { frame, x: 10, y: 20, selectionText: 'private', linkURL: 'https://example.org' }, window, suggestions);
      return contextHooks.updateMenu(suggestions.length ? [...suggestions, ...items] : items);
    };
    return { call, event, window, sender, messages, rightClick };
  }
  return { createWindow, clicks, items };
}

test('only visible rows cross IPC and only enabled commands run, once, in the originating window', () => {
  const { createWindow, clicks } = fixture();
  const first = createWindow();
  const other = createWindow();
  first.call('listen', true);
  other.call('listen', true);
  const { id, groups } = first.call('open', 'zh-CN');
  assert.deepEqual(groups, [{ key: 'edit', label: '编辑', items: [
    { key: 'copy', command: 1, enabled: true, label: 'Copy A&B', shortcut: 'Ctrl+C' },
    null,
    { key: 'paste', command: 3, enabled: false, label: 'Paste', shortcut: undefined },
  ] }]);
  other.call('open', 'en');
  assert.throws(() => other.call('finish', id, 1));
  for (const command of [2, 3, 99, '1']) assert.throws(() => first.call('finish', id, command));
  first.call('finish', id, 1);
  assert.throws(() => first.call('finish', id, 1));
  assert.deepEqual(clicks, [[first.window, first.sender]]);
});

test('only a subscribed local top frame replaces the native context menu', () => {
  const { createWindow, items } = fixture();
  const { call, sender, event, rightClick, messages } = createWindow();
  assert.equal(rightClick(), items);
  call('listen', true);
  assert.equal(rightClick({}), items);
  sender.local = false;
  assert.equal(rightClick(), items);
  assert.throws(() => call('open', 'en'), /local app window/);
  sender.local = true;
  event.senderFrame = {};
  assert.throws(() => call('listen', true), /local app window/);
  event.senderFrame = sender.mainFrame;
  assert.deepEqual(rightClick(), []);
  assert.equal(messages.length, 1);
  const [{ channel, popup }] = messages;
  assert.equal(channel, 'openchamber:context-menu');
  assert.deepEqual(Object.keys(popup).sort(), ['id', 'items', 'x', 'y']);
  assert.deepEqual([popup.x, popup.y], [10, 20]);
  assert.equal(popup.items[0].label, 'Copy A&B');
  call('listen', false);
  assert.equal(rightClick(), items);
  assert.throws(() => call('finish', popup.id, 1));
});

test('spelling suggestions without a menu ID retain their own labels and command IDs', () => {
  const { call, rightClick, messages } = fixture().createWindow();
  call('listen', true);
  rightClick(undefined, [
    { label: 'word', commandId: 4, visible: true, enabled: true },
    { label: 'world', commandId: 5, visible: true, enabled: true },
  ]);
  assert.deepEqual(messages[0].popup.items.slice(0, 2).map(({ key, label, command }) => [key, label, command]), [
    ['spellingSuggestion', 'word', 4], ['spellingSuggestion', 'world', 5],
  ]);
});

test('a late close cannot dismiss a newer popup and an old selection cannot execute', () => {
  const { createWindow, clicks } = fixture();
  const { call, messages, rightClick } = createWindow();
  call('listen', true);
  const previous = call('open', 'en');
  rightClick();
  const next = messages[0].popup;
  assert.throws(() => call('finish', previous.id, 1));
  call('finish', previous.id, null);
  call('finish', next.id, 1);
  assert.equal(clicks.length, 1);
  const dismissed = call('open', 'en');
  call('finish', dismissed.id, null);
  assert.throws(() => call('finish', dismissed.id, 1));
});

for (const reason of ['blur', 'did-navigate', 'render-process-gone', 'closed']) {
  test(`${reason} retires the popup and its commands`, () => {
    const { createWindow, clicks, items } = fixture();
    const { call, sender, window, rightClick } = createWindow();
    call('listen', true);
    const { id } = call('open', 'en');
    if (reason === 'blur' || reason === 'closed') window.emit(reason);
    else sender.emit(reason);
    assert.throws(() => call('finish', id, 1));
    assert.equal(clicks.length, 0);
    if (reason !== 'blur') assert.equal(rightClick(), items);
  });
}
