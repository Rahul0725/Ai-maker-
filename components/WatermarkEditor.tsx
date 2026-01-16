import React, { useRef, useEffect, useState, useCallback } from 'react';
import { ProcessedImage, WatermarkSettings, WatermarkType } from '../types';
import { DEFAULT_SETTINGS } from '../constants';

interface WatermarkEditorProps {
  image: ProcessedImage;
  settings: WatermarkSettings;
  onSettingsChange: (settings: WatermarkSettings) => void;
  isProcessing: boolean;
  onExport: (blob: Blob) => void;
}

const WatermarkEditor: React.FC<WatermarkEditorProps> = ({ 
  image, 
  settings, 
  onSettingsChange, 
  isProcessing,
  onExport 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scaleFactor, setScaleFactor] = useState(1);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);

  // Load logo if exists
  useEffect(() => {
    if (settings.logoData) {
      const img = new Image();
      img.src = settings.logoData;
      img.onload = () => setLogoImg(img);
    } else {
      setLogoImg(null);
    }
  }, [settings.logoData]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.src = image.originalData;
    
    img.onload = () => {
      // 1. Setup Canvas Dimensions
      canvas.width = img.width;
      canvas.height = img.height;
      
      // 2. Draw Background Image
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      // 3. Configure Watermark Styles
      ctx.globalAlpha = settings.opacity;
      
      const posX = (settings.position.x / 100) * canvas.width;
      const posY = (settings.position.y / 100) * canvas.height;
      
      ctx.translate(posX, posY);
      ctx.rotate((settings.rotation * Math.PI) / 180);
      ctx.scale(settings.scale, settings.scale);

      // 4. Draw Watermark Content
      if (settings.type === WatermarkType.PATTERN) {
         // Reset transformation for pattern to fill screen, or implement tiling logic
         // For simple pattern mode, let's just tile text or logo across the whole image
         // We need to undo the translate/rotate/scale for the pattern fill to work globally
         ctx.setTransform(1, 0, 0, 1, 0, 0); 
         ctx.globalAlpha = settings.opacity;

         // Create a temporary canvas for the pattern tile
         const patternCanvas = document.createElement('canvas');
         const tileSize = 200 + (settings.tileGap || 0);
         patternCanvas.width = tileSize;
         patternCanvas.height = tileSize;
         const pCtx = patternCanvas.getContext('2d');
         
         if (pCtx) {
           pCtx.translate(tileSize / 2, tileSize / 2);
           pCtx.rotate((-45 * Math.PI) / 180); // Default diagonal for pattern
           
           if (settings.text) {
             pCtx.fillStyle = settings.color;
             pCtx.font = `bold ${settings.fontSize}px Inter, sans-serif`;
             pCtx.textAlign = 'center';
             pCtx.textBaseline = 'middle';
             pCtx.fillText(settings.text, 0, 0);
           } else if (logoImg) {
              const aspect = logoImg.width / logoImg.height;
              const logoH = 50; 
              const logoW = logoH * aspect;
              pCtx.drawImage(logoImg, -logoW/2, -logoH/2, logoW, logoH);
           }
         }

         const pattern = ctx.createPattern(patternCanvas, 'repeat');
         if (pattern) {
           ctx.fillStyle = pattern;
           ctx.fillRect(0, 0, canvas.width, canvas.height);
         }

      } else if (settings.type === WatermarkType.TEXT) {
        ctx.fillStyle = settings.color;
        ctx.font = `bold ${settings.fontSize}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Add shadow for better visibility
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 4;
        ctx.fillText(settings.text, 0, 0);
      } else if (settings.type === WatermarkType.LOGO && logoImg) {
        const aspect = logoImg.width / logoImg.height;
        // Base logo size relative to canvas
        const baseSize = Math.min(canvas.width, canvas.height) * 0.2; 
        const drawWidth = baseSize;
        const drawHeight = baseSize / aspect;
        
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 4;
        ctx.drawImage(logoImg, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset
    };
  }, [image, settings, logoImg]);

  useEffect(() => {
    draw();
  }, [draw]);

  // Responsive scaling of the canvas in the DOM
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current && image) {
        const containerW = containerRef.current.clientWidth;
        const containerH = containerRef.current.clientHeight || 500;
        const imgAspect = image.width / image.height;
        const containerAspect = containerW / containerH;
        
        // Fit contained
        if (imgAspect > containerAspect) {
             setScaleFactor(containerW / image.width);
        } else {
             setScaleFactor(containerH / image.height);
        }
      }
    };
    window.addEventListener('resize', updateSize);
    updateSize();
    return () => window.removeEventListener('resize', updateSize);
  }, [image]);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (settings.type === WatermarkType.PATTERN) return; // No drag in pattern mode
    if (e.buttons !== 1 || !canvasRef.current) return;
    
    // Calculate movement delta
    // In a real app we'd use more complex drag logic (pointer down/up)
    // For this demo, we assume the user is just dragging the sliders for position mostly, 
    // but tap-to-move logic would go here.
    // Simplifying to click-to-place for now.
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    onSettingsChange({
      ...settings,
      position: { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) }
    });
  };

  return (
    <div ref={containerRef} className="w-full h-full flex items-center justify-center bg-gray-100/50 dark:bg-black/20 rounded-xl overflow-hidden relative">
      <canvas
        ref={canvasRef}
        className={`shadow-2xl transition-opacity duration-300 ${isProcessing ? 'opacity-50 blur-sm' : 'opacity-100'}`}
        style={{
            width: image.width * scaleFactor,
            height: image.height * scaleFactor,
            maxWidth: '100%',
            maxHeight: '100%',
            cursor: settings.type !== 'PATTERN' ? 'crosshair' : 'default'
        }}
        onPointerDown={handlePointerMove}
        onPointerMove={(e) => e.buttons === 1 && handlePointerMove(e)}
      />
      {isProcessing && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
              <div className="bg-white/80 dark:bg-black/80 px-6 py-3 rounded-full shadow-lg backdrop-blur-md flex items-center gap-3">
                  <div className="w-5 h-5 border-2 border-apple-blue border-t-transparent rounded-full animate-spin"></div>
                  <span className="font-medium text-sm text-gray-800 dark:text-gray-200">AI Analyzing...</span>
              </div>
          </div>
      )}
    </div>
  );
};

export default WatermarkEditor;