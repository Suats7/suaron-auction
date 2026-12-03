import { contextBridge } from 'electron';

declare const __SUARON_APP_VERSION__: string;

const appVersion =
  typeof __SUARON_APP_VERSION__ === 'string' ? __SUARON_APP_VERSION__ : '1.0.0';

contextBridge.exposeInMainWorld('suaronDesktop', {
  isDesktop: true,
  version: appVersion,
  platform: process.platform,
});
