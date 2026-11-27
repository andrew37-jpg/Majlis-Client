export interface HostButton {
  onClick(action: () => void): void; offClick(action: () => void): void;
  setText?(text: string): void;
  setParams?(params: {color?: string; text_color?: string; has_shine_effect?: boolean}): void;
  show?(): void; hide(): void; enable?(): void; disable?(): void;
  showProgress?(leaveActive: boolean): void; hideProgress?(): void;
}
export interface MiniAppSdk {
  initData?: string; viewportHeight?: number;
  requestWriteAccess?(callback: (allowed: boolean) => void): void;
  initDataUnsafe?: unknown;
  safeAreaInset?: {top?: number; bottom?: number};
  contentSafeAreaInset?: {top?: number; bottom?: number};
  ready?(): void; expand?(): void; close?(): void;
  isFullscreen?: boolean;
  requestFullscreen?(): void;
  isVersionAtLeast?(version: string): boolean;
  BackButton?: HostButton; MainButton?: HostButton;
  openLink?(url: string): void; openTelegramLink?(url: string): void;
  onEvent?(name: string, callback: () => void): void;
  offEvent?(name: string, callback: () => void): void;
  HapticFeedback?: { impactOccurred?(style: string): void; notificationOccurred?(kind: 'success' | 'error'): void };
}
export interface YandexMapsSdk {
  ready: Promise<unknown>;
  YMap: Function; YMapDefaultSchemeLayer: Function; YMapDefaultFeaturesLayer: Function;
}
declare global {
  interface Window { Telegram?: {WebApp?: MiniAppSdk}; WebApp?: MiniAppSdk; ymaps3?: YandexMapsSdk; }
}
