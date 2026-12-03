/// <reference types="vite/client" />

interface SuaronDesktopBridge {
  isDesktop: boolean;
  version: string;
  platform: string;
}

interface Window {
  suaronDesktop?: SuaronDesktopBridge;
}
