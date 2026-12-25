import path from 'node:path';

export function configureDesktopIdentity(app, { isDev, userDataDir, platform = process.platform }) {
  const versionBeforeRename = app.getVersion();
  app.setName('Reveal');
  // external: https://github.com/electron/electron/blob/main/default_app/main.ts Preserve the version before renaming an unpackaged app; Electron default_app uses setVersion for package versions.
  if (app.getVersion() !== versionBeforeRename) {
    app.setVersion(versionBeforeRename);
  }

  if (userDataDir) {
    app.setPath('userData', userDataDir);
    app.setAppLogsPath(path.join(userDataDir, 'logs'));
    return;
  }
  if (!isDev && app.commandLine.hasSwitch('user-data-dir')) return;

  const profileName = isDev ? 'OpenChamber Dev' : 'OpenChamber';
  app.setPath('userData', path.join(app.getPath('appData'), profileName));
  if (platform === 'darwin') {
    app.setAppLogsPath(path.join(app.getPath('home'), 'Library', 'Logs', 'OpenChamber'));
  }
}
