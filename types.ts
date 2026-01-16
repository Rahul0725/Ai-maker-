export enum WatermarkType {
  TEXT = 'TEXT',
  LOGO = 'LOGO',
  PATTERN = 'PATTERN'
}

export interface Coordinates {
  x: number; // Percentage 0-100
  y: number; // Percentage 0-100
}

export interface WatermarkSettings {
  type: WatermarkType;
  text: string;
  logoData: string | null; // Base64
  opacity: number; // 0-1
  scale: number; // 0.1-5
  rotation: number; // degrees
  position: Coordinates;
  color: string;
  fontSize: number;
  tileGap?: number; // For pattern mode
}

export interface Preset {
  id: string;
  name: string;
  settings: WatermarkSettings;
}

export interface ProcessedImage {
  id: string;
  originalData: string; // Base64
  thumbnailData: string; // Base64 (smaller)
  name: string;
  width: number;
  height: number;
  aiAnalysis?: AIAnalysisResult;
  status: 'pending' | 'analyzing' | 'ready' | 'exporting' | 'completed';
  timestamp: number;
}

export interface AIAnalysisResult {
  recommendedPosition: Coordinates;
  recommendedColor: string;
  recommendedOpacity: number;
  reasoning: string;
}

export type ExportFormat = 'image/jpeg' | 'image/png' | 'image/webp';