import { WatermarkSettings, WatermarkType } from './types';

export const DEFAULT_SETTINGS: WatermarkSettings = {
  type: WatermarkType.TEXT,
  text: 'CONFIDENTIAL',
  logoData: null,
  opacity: 0.7,
  scale: 1,
  rotation: 0,
  position: { x: 50, y: 50 },
  color: '#FFFFFF',
  fontSize: 48,
  tileGap: 100,
};

export const MOCK_HISTORY_KEY = 'markr_history_v1';
export const PRESETS_KEY = 'markr_presets_v1';
export const THEME_KEY = 'markr_theme_v1';