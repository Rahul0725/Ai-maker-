import { WatermarkSettings, WatermarkType } from '../types';

export const generateWatermarkedImage = async (
  originalImageBase64: string,
  settings: WatermarkSettings
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = originalImageBase64;
    img.onerror = reject;
    
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }

      canvas.width = img.width;
      canvas.height = img.height;

      // Draw Background
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      // Prepare Logo if needed
      let logoImg: HTMLImageElement | null = null;
      if ((settings.type === WatermarkType.LOGO || settings.type === WatermarkType.PATTERN) && settings.logoData) {
        await new Promise<void>((res) => {
          const l = new Image();
          l.src = settings.logoData!;
          l.onload = () => { logoImg = l; res(); };
          l.onerror = () => res(); // Continue even if logo fails
        });
      }

      // Configure Styles
      ctx.globalAlpha = settings.opacity;
      const posX = (settings.position.x / 100) * canvas.width;
      const posY = (settings.position.y / 100) * canvas.height;

      ctx.translate(posX, posY);
      ctx.rotate((settings.rotation * Math.PI) / 180);
      ctx.scale(settings.scale, settings.scale);

      // Draw Watermark
      if (settings.type === WatermarkType.PATTERN) {
         ctx.setTransform(1, 0, 0, 1, 0, 0); 
         ctx.globalAlpha = settings.opacity;

         const patternCanvas = document.createElement('canvas');
         const tileSize = 200 + (settings.tileGap || 0);
         patternCanvas.width = tileSize;
         patternCanvas.height = tileSize;
         const pCtx = patternCanvas.getContext('2d');
         
         if (pCtx) {
           pCtx.translate(tileSize / 2, tileSize / 2);
           pCtx.rotate((-45 * Math.PI) / 180);
           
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
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 4;
        ctx.fillText(settings.text, 0, 0);
      } else if (settings.type === WatermarkType.LOGO && logoImg) {
        const aspect = logoImg.width / logoImg.height;
        const baseSize = Math.min(canvas.width, canvas.height) * 0.2; 
        const drawWidth = baseSize;
        const drawHeight = baseSize / aspect;
        
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 4;
        ctx.drawImage(logoImg, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);

      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas conversion failed'));
      }, 'image/jpeg', 0.95);
    };
  });
};