import React, { useState, useEffect, useCallback } from 'react';
import { ProcessedImage, WatermarkSettings, WatermarkType, Preset } from './types';
import { DEFAULT_SETTINGS, THEME_KEY } from './constants';
import { analyzeImageForWatermark } from './services/geminiService';
import { saveToHistory, getHistory, savePreset, getPresets, deletePreset } from './services/storageService';
import { generateWatermarkedImage } from './services/watermarkService';
import WatermarkEditor from './components/WatermarkEditor';
import { UploadIcon, MagicIcon, DownloadIcon, MoonIcon, SunIcon, GridIcon } from './components/Icon';

const App: React.FC = () => {
  const [images, setImages] = useState<ProcessedImage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<WatermarkSettings>(DEFAULT_SETTINGS);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  
  // Batch Processing State
  const [processingQueue, setProcessingQueue] = useState<string[]>([]);
  const [batchMode, setBatchMode] = useState<'analyze' | 'export' | null>(null);

  // Load Theme
  useEffect(() => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      setIsDarkMode(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  // Load Data
  useEffect(() => {
    getHistory().then(setHistory);
    getPresets().then(setPresets);
  }, []);

  const toggleTheme = () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    localStorage.setItem(THEME_KEY, newMode ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      // Explicitly type files as File[] to prevent 'unknown' inference
      const files: File[] = Array.from(e.target.files);
      const newImages: ProcessedImage[] = [];

      for (const file of files) {
        const reader = new FileReader();
        const promise = new Promise<ProcessedImage>((resolve) => {
          reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
              const id = Math.random().toString(36).substr(2, 9);
              const canvas = document.createElement('canvas');
              const ctx = canvas.getContext('2d');
              const thumbW = 100;
              const thumbH = (img.height / img.width) * thumbW;
              canvas.width = thumbW;
              canvas.height = thumbH;
              ctx?.drawImage(img, 0, 0, thumbW, thumbH);
              
              resolve({
                id,
                originalData: ev.target?.result as string,
                thumbnailData: canvas.toDataURL(),
                name: file.name,
                width: img.width,
                height: img.height,
                status: 'pending',
                timestamp: Date.now()
              });
            };
            img.src = ev.target?.result as string;
          };
        });
        reader.readAsDataURL(file);
        newImages.push(await promise);
      }

      setImages(prev => [...prev, ...newImages]);
      if (!selectedId && newImages.length > 0) {
        setSelectedId(newImages[0].id);
        // Auto-trigger AI for first image only if list was empty
        if (images.length === 0) runAiAnalysis(newImages[0]);
      }
    }
  };

  const runAiAnalysis = async (img: ProcessedImage) => {
    setIsProcessingAI(true);
    try {
      setImages(prev => prev.map(p => p.id === img.id ? { ...p, status: 'analyzing' } : p));
      const result = await analyzeImageForWatermark(img.originalData);
      
      // Only update global settings if it's the currently selected image to avoid confusion
      if (selectedId === img.id) {
        setSettings(prev => ({
          ...prev,
          position: result.recommendedPosition,
          color: result.recommendedColor,
          opacity: result.recommendedOpacity
        }));
      }
      
      // Update image status and store specific analysis
      setImages(prev => prev.map(p => p.id === img.id ? { ...p, aiAnalysis: result, status: 'ready' } : p));
    } catch (e) {
      console.error("AI Analysis failed", e);
      setImages(prev => prev.map(p => p.id === img.id ? { ...p, status: 'ready' } : p));
    } finally {
      setIsProcessingAI(false);
    }
  };

  const activeImage = images.find(i => i.id === selectedId);

  const handleExport = useCallback(async (img: ProcessedImage, currentSettings: WatermarkSettings) => {
     try {
        setImages(prev => prev.map(p => p.id === img.id ? { ...p, status: 'exporting' } : p));
        
        const blob = await generateWatermarkedImage(img.originalData, currentSettings);
        
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `watermarked_${img.name}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        await saveToHistory(img, currentSettings);
        setHistory(await getHistory());
        
        setImages(prev => prev.map(p => p.id === img.id ? { ...p, status: 'completed' } : p));
     } catch (e) {
        console.error("Export failed", e);
        setImages(prev => prev.map(p => p.id === img.id ? { ...p, status: 'ready' } : p));
     }
  }, []);

  // --- PRESET LOGIC ---
  const handleSavePreset = async () => {
      const name = window.prompt("Enter a name for this preset:");
      if (name) {
          const newPreset: Preset = {
              id: Math.random().toString(36).substr(2, 9),
              name,
              settings
          };
          await savePreset(newPreset);
          setPresets(await getPresets());
      }
  };

  const handleLoadPreset = (presetId: string) => {
      const preset = presets.find(p => p.id === presetId);
      if (preset) {
          setSettings(preset.settings);
      }
  };

  // --- BATCH LOGIC ---
  const startBatch = (mode: 'analyze' | 'export') => {
      if (images.length === 0) return;
      setBatchMode(mode);
      // Add all non-completed images to queue
      const ids = images.map(i => i.id);
      setProcessingQueue(ids);
  };

  useEffect(() => {
    // Process Queue
    const processNext = async () => {
        if (processingQueue.length === 0) {
            setBatchMode(null);
            return;
        }

        const currentId = processingQueue[0];
        const img = images.find(i => i.id === currentId);

        if (img) {
            if (batchMode === 'analyze') {
                await runAiAnalysis(img);
            } else if (batchMode === 'export') {
                // Determine settings: use AI result if available, otherwise global settings
                // For consistency in batch, we typically use the GLOBAL settings unless configured otherwise.
                // However, if AI analysis exists, let's use global settings but potentially respect positioning? 
                // No, "Export All" usually implies "Apply what I see on screen to everyone".
                await handleExport(img, settings);
                // Artificial delay to prevent browser blocking downloads
                await new Promise(r => setTimeout(r, 500)); 
            }
        }

        // Remove processed item
        setProcessingQueue(prev => prev.slice(1));
    };

    if (processingQueue.length > 0 && !isProcessingAI) {
        processNext();
    }
  }, [processingQueue, batchMode, images, settings, handleExport, isProcessingAI]);


  return (
    <div className="min-h-screen text-gray-900 dark:text-gray-100 transition-colors duration-300">
      
      {/* Header */}
      <header className="fixed top-0 w-full z-50 glass-panel h-16 flex items-center justify-between px-6 shadow-sm">
        <div className="flex items-center gap-2">
           <div className="w-8 h-8 bg-gradient-to-br from-apple-blue to-purple-600 rounded-lg shadow-lg flex items-center justify-center text-white font-bold">M</div>
           <h1 className="text-xl font-semibold tracking-tight">Markr AI</h1>
        </div>
        <div className="flex items-center gap-4">
          <button onClick={toggleTheme} className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
            {isDarkMode ? <SunIcon className="w-5 h-5" /> : <MoonIcon className="w-5 h-5" />}
          </button>
          <label className="cursor-pointer bg-apple-darkGray dark:bg-white text-white dark:text-black px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2">
            <UploadIcon className="w-4 h-4" />
            <span>Upload</span>
            <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>
      </header>

      <main className="pt-20 pb-6 px-4 max-w-7xl mx-auto h-screen flex flex-col md:flex-row gap-6">
        
        {/* Left Sidebar: Thumbnails & Batch Actions */}
        {images.length > 0 && (
            <div className="w-full md:w-64 flex md:flex-col gap-4 flex-shrink-0 h-24 md:h-full">
                {/* Batch Actions */}
                <div className="hidden md:flex flex-col gap-2 p-4 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700">
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Batch Actions</h3>
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                            onClick={() => startBatch('analyze')}
                            disabled={!!batchMode}
                            className="px-3 py-2 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-300 rounded-lg text-xs font-medium hover:bg-purple-200 transition-colors disabled:opacity-50"
                        >
                            Analyze All
                        </button>
                        <button 
                            onClick={() => startBatch('export')}
                            disabled={!!batchMode}
                            className="px-3 py-2 bg-blue-100 dark:bg-blue-900/30 text-apple-blue rounded-lg text-xs font-medium hover:bg-blue-200 transition-colors disabled:opacity-50"
                        >
                            Export All
                        </button>
                    </div>
                    {batchMode && (
                        <div className="mt-2">
                            <div className="flex justify-between text-xs text-gray-500 mb-1">
                                <span>Processing...</span>
                                <span>{images.length - processingQueue.length}/{images.length}</span>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-1.5 dark:bg-gray-700">
                                <div 
                                    className="bg-apple-blue h-1.5 rounded-full transition-all duration-300" 
                                    style={{ width: `${((images.length - processingQueue.length) / images.length) * 100}%` }}
                                ></div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Thumbnails List */}
                <div className="flex md:flex-col gap-3 overflow-x-auto md:overflow-y-auto no-scrollbar pb-2 md:pb-20 h-full">
                    {images.map(img => (
                        <button 
                            key={img.id}
                            onClick={() => setSelectedId(img.id)}
                            className={`relative w-20 md:w-full h-20 md:h-24 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all flex items-center justify-center bg-gray-100 dark:bg-gray-800
                                ${selectedId === img.id ? 'border-apple-blue ring-2 ring-apple-blue/20' : 'border-transparent opacity-80 hover:opacity-100'}`}
                        >
                            <img src={img.thumbnailData} alt="thumb" className="w-full h-full object-cover" />
                            
                            {/* Status Indicators */}
                            {img.status === 'completed' && (
                                <div className="absolute top-1 right-1 bg-green-500 text-white p-0.5 rounded-full">
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                                </div>
                            )}
                            {(img.status === 'analyzing' || img.status === 'exporting') && (
                                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                </div>
                            )}
                        </button>
                    ))}
                </div>
            </div>
        )}

        {/* Main Editor Area */}
        <div className="flex-1 bg-white dark:bg-gray-800 rounded-3xl shadow-xl border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col relative animate-fade-in min-h-[500px]">
           {activeImage ? (
               <>
                 <div className="flex-1 relative p-4 bg-gray-50 dark:bg-gray-900/50">
                     <WatermarkEditor 
                        image={activeImage} 
                        settings={settings}
                        onSettingsChange={setSettings}
                        isProcessing={isProcessingAI}
                        onExport={(blob) => handleExport(activeImage, settings)}
                     />
                 </div>
                 
                 {/* Floating Toolbar */}
                 <div className="glass-panel border-t border-gray-200 dark:border-gray-700 p-6 flex flex-col gap-6">
                    
                    {/* Top Row: Presets & Main Actions */}
                    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                        
                        {/* Presets & Type */}
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex bg-gray-100 dark:bg-gray-900 rounded-lg p-1">
                                <button 
                                    onClick={() => setSettings({...settings, type: WatermarkType.TEXT})}
                                    className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${settings.type === WatermarkType.TEXT ? 'bg-white dark:bg-gray-700 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
                                >
                                    Text
                                </button>
                                <button 
                                    onClick={() => setSettings({...settings, type: WatermarkType.PATTERN})}
                                    className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1 ${settings.type === WatermarkType.PATTERN ? 'bg-white dark:bg-gray-700 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'}`}
                                >
                                    <GridIcon className="w-3 h-3" /> Pattern
                                </button>
                            </div>

                            {/* Preset Dropdown */}
                            <div className="flex items-center gap-2">
                                <select 
                                    className="bg-gray-100 dark:bg-gray-900 border-none rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-apple-blue max-w-[150px]"
                                    onChange={(e) => handleLoadPreset(e.target.value)}
                                    value=""
                                >
                                    <option value="" disabled>Load Preset...</option>
                                    {presets.map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                                <button 
                                    onClick={handleSavePreset}
                                    className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-900 text-gray-600 hover:text-apple-blue transition-colors"
                                    title="Save current settings as preset"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-2 w-full lg:w-auto justify-end">
                             <button 
                                onClick={() => runAiAnalysis(activeImage)}
                                disabled={isProcessingAI}
                                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 text-white rounded-full text-sm font-medium hover:shadow-lg hover:scale-105 transition-all disabled:opacity-50"
                            >
                                <MagicIcon className="w-4 h-4" />
                                <span>AI Auto-Place</span>
                            </button>
                            
                            <button 
                                onClick={() => handleExport(activeImage, settings)}
                                className="flex items-center gap-2 px-6 py-2 bg-apple-blue text-white rounded-full text-sm font-medium hover:bg-blue-600 transition-colors shadow-md hover:shadow-xl"
                            >
                                <DownloadIcon className="w-4 h-4" />
                                Export
                            </button>
                        </div>
                    </div>

                    {/* Bottom Row: Controls */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {settings.type !== WatermarkType.LOGO && (
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Content</label>
                                <input 
                                    type="text" 
                                    value={settings.text}
                                    onChange={(e) => setSettings({...settings, text: e.target.value})}
                                    className="w-full bg-gray-100 dark:bg-gray-900 border-none rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-apple-blue outline-none"
                                />
                            </div>
                        )}
                        
                        <div className="space-y-2">
                            <div className="flex justify-between">
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Opacity</label>
                                <span className="text-xs text-gray-400">{Math.round(settings.opacity * 100)}%</span>
                            </div>
                            <input 
                                type="range" 
                                min="0.1" max="1" step="0.05"
                                value={settings.opacity}
                                onChange={(e) => setSettings({...settings, opacity: parseFloat(e.target.value)})}
                                className="w-full accent-apple-blue h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                            />
                        </div>

                        <div className="space-y-2">
                            <div className="flex justify-between">
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Size</label>
                                <span className="text-xs text-gray-400">{(settings.scale).toFixed(1)}x</span>
                            </div>
                            <input 
                                type="range" 
                                min="0.1" max="3" step="0.1"
                                value={settings.scale}
                                onChange={(e) => setSettings({...settings, scale: parseFloat(e.target.value)})}
                                className="w-full accent-apple-blue h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                            />
                        </div>
                        
                         <div className="space-y-2">
                             <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Color</label>
                             <div className="flex gap-2">
                                {['#FFFFFF', '#000000', '#FF3B30', '#007AFF', '#FFD60A'].map(c => (
                                    <button
                                        key={c}
                                        onClick={() => setSettings({...settings, color: c})}
                                        className={`w-8 h-8 rounded-full border-2 ${settings.color === c ? 'border-apple-blue scale-110' : 'border-transparent hover:scale-105'} transition-all shadow-sm`}
                                        style={{backgroundColor: c}}
                                    />
                                ))}
                                <input 
                                    type="color"
                                    value={settings.color}
                                    onChange={(e) => setSettings({...settings, color: e.target.value})}
                                    className="w-8 h-8 rounded-full overflow-hidden border-0 p-0 cursor-pointer"
                                />
                             </div>
                         </div>
                    </div>
                 </div>
               </>
           ) : (
             <div className="flex-1 flex flex-col items-center justify-center text-center p-10">
                 <div className="w-24 h-24 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mb-6">
                     <UploadIcon className="w-10 h-10 text-gray-400" />
                 </div>
                 <h3 className="text-2xl font-bold mb-2">Start Watermarking</h3>
                 <p className="text-gray-500 dark:text-gray-400 max-w-sm mb-8">
                     Upload your photos and let AI find the perfect placement for your watermark.
                 </p>
                 <label className="cursor-pointer bg-apple-blue text-white px-8 py-3 rounded-full font-semibold hover:shadow-lg hover:shadow-blue-500/30 transition-all transform hover:-translate-y-1">
                     Select Photos
                     <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileUpload} />
                 </label>
             </div>
           )}
        </div>
        
        {/* Right Sidebar: History */}
        {history.length > 0 && (
            <div className="hidden lg:flex w-64 flex-col gap-4 pl-2 flex-shrink-0">
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">History</h3>
                <div className="flex flex-col gap-3 overflow-y-auto h-full pb-20 no-scrollbar">
                    {history.map((item, idx) => (
                        <div key={idx} className="bg-white dark:bg-gray-800 p-3 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex gap-3 items-center group cursor-pointer hover:border-apple-blue transition-colors">
                            <img src={item.thumbnail} className="w-12 h-12 rounded-lg object-cover bg-gray-100" />
                            <div className="overflow-hidden">
                                <p className="text-sm font-medium truncate">{item.name}</p>
                                <p className="text-xs text-gray-400">{new Date(item.timestamp).toLocaleTimeString()}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        )}

      </main>
    </div>
  );
};

export default App;