import { ProcessedImage, WatermarkSettings, Preset } from "../types";
import { MOCK_HISTORY_KEY, PRESETS_KEY } from "../constants";

// History Methods
export const saveToHistory = async (image: ProcessedImage, settings: WatermarkSettings): Promise<void> => {
  try {
    const historyItem = {
      id: image.id,
      thumbnail: image.thumbnailData,
      name: image.name,
      timestamp: Date.now(),
      settings: settings
    };

    const existingHistoryJson = localStorage.getItem(MOCK_HISTORY_KEY);
    const history = existingHistoryJson ? JSON.parse(existingHistoryJson) : [];
    
    const newHistory = [historyItem, ...history].slice(0, 20);
    localStorage.setItem(MOCK_HISTORY_KEY, JSON.stringify(newHistory));
  } catch (e) {
    console.error("Failed to save history", e);
  }
};

export const getHistory = async (): Promise<any[]> => {
  try {
    const json = localStorage.getItem(MOCK_HISTORY_KEY);
    return json ? JSON.parse(json) : [];
  } catch (e) {
    return [];
  }
};

export const clearHistory = async () => {
  localStorage.removeItem(MOCK_HISTORY_KEY);
};

// Preset Methods
export const savePreset = async (preset: Preset): Promise<void> => {
  try {
    const existing = await getPresets();
    const updated = [...existing, preset];
    localStorage.setItem(PRESETS_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to save preset", e);
  }
};

export const getPresets = async (): Promise<Preset[]> => {
  try {
    const json = localStorage.getItem(PRESETS_KEY);
    return json ? JSON.parse(json) : [];
  } catch (e) {
    return [];
  }
};

export const deletePreset = async (id: string): Promise<void> => {
  try {
    const existing = await getPresets();
    const updated = existing.filter(p => p.id !== id);
    localStorage.setItem(PRESETS_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to delete preset", e);
  }
};