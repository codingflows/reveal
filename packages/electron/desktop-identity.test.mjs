import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { configureDesktopIdentity } from './desktop-identity.mjs';
import { menuLabel } from './menu-locales.mjs';
import pkg from './package.json' with { type: 'json' };

function launch({ isDev = false, userDataDir, commandLineDir, platform = 'win32' } = {}) {
  const paths = { appData: 'profiles', home: 'home', userData: commandLineDir };
  const app = {
    version: pkg.version,
    getVersion: () => app.version,
    setVersion: (value) => { app.version = value; },
    setName: (value) => { app.name = value; app.version = '0.0.0'; },
    getPath: (key) => paths[key],
    setPath: (key, value) => { paths[key] = value; },
    setAppLogsPath: (value) => { paths.logs = value; },
    commandLine: { hasSwitch: (key) => key === 'user-data-dir' && Boolean(commandLineDir) },
  };
  configureDesktopIdentity(app, { isDev, userDataDir, platform });
  return { name: app.name, version: app.version, ...paths };
}

test('the running app, package and native menu have the same display name', () => {
  const desktop = launch();
  assert.equal(desktop.name, 'Reveal');
  assert.equal(desktop.name, pkg.build.productName);
  assert.equal(desktop.name, menuLabel('zh-CN', 'app.name'));
  assert.equal(desktop.version, pkg.version);
});

test('desktop keeps existing profiles and explicit path overrides', () => {
  assert.equal(launch().userData, path.join('profiles', 'OpenChamber'));
  assert.equal(launch({ isDev: true }).userData, path.join('profiles', 'OpenChamber Dev'));
  assert.equal(launch({ platform: 'darwin' }).logs, path.join('home', 'Library', 'Logs', 'OpenChamber'));
  assert.equal(launch({ commandLineDir: 'chosen' }).userData, 'chosen');
  const custom = launch({ isDev: true, userDataDir: 'custom' });
  assert.equal(custom.userData, 'custom');
  assert.equal(custom.logs, path.join('custom', 'logs'));
});
