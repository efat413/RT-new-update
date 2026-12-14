/**
 * Utility for processing and compressing image files uploaded from the user's device.
 * Converts File objects to optimized Base64 Data URLs suitable for localStorage persistence.
 */
export async function processImageFile(
  file: File,
  maxDimension: number = 1400,
  quality: number = 0.88
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WEBP, SVG, or ICO).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file from device.'));
    reader.onload = () => {
      const rawResult = reader.result as string;

      // SVGs and ICOs can be preserved directly as data URLs
      if (file.type === 'image/svg+xml' || file.type === 'image/x-icon' || file.name.endsWith('.ico')) {
        resolve(rawResult);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(rawResult);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawResult);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const compressed = canvas.toDataURL(mime, quality);
          resolve(compressed);
        } catch {
          resolve(rawResult);
        }
      };
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });
}

export interface OptimizedImageResult {
  primary: File;
  variants: Record<number, File>;
}

/**
 * Converts eligible raster uploads (PNG/JPG/WEBP) into compressed WebP on the client
 * and produces pre-sized WebP variants so Cloudflare Workers + D1 can serve
 * responsive images without needing server-side Sharp.
 */
export async function optimizeImageForUpload(
  file: File,
  options?: {
    maxDimension?: number;
    quality?: number;
    variantWidths?: number[];
  }
): Promise<OptimizedImageResult> {
  const maxDimension = options?.maxDimension ?? 1400;
  const quality = options?.quality ?? 0.84;
  const variantWidths = options?.variantWidths ?? [];

  if (
    !file ||
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/x-icon' ||
    file.type === 'image/vnd.microsoft.icon' ||
    file.type === 'image/gif' ||
    file.name.toLowerCase().endsWith('.ico')
  ) {
    return { primary: file, variants: {} };
  }

  try {
    const objectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : null;

    if (!objectUrl) {
      return { primary: file, variants: {} };
    }

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode image'));
        el.src = objectUrl;
      });

      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;
      if (!origW || !origH) {
        return { primary: file, variants: {} };
      }

      const canvasToWebpFile = async (w: number, h: number, q: number, suffix: string): Promise<File | null> => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, w, h);

        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), 'image/webp', q);
        });
        if (!blob || blob.type !== 'image/webp' || blob.size === 0) {
          return null;
        }
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
        return new File([blob], `${baseName}${suffix}.webp`, { type: 'image/webp' });
      };

      let targetW = origW;
      let targetH = origH;
      let wasDownscaled = false;
      if (targetW > maxDimension || targetH > maxDimension) {
        wasDownscaled = true;
        if (targetW > targetH) {
          targetH = Math.max(1, Math.round((targetH * maxDimension) / targetW));
          targetW = maxDimension;
        } else {
          targetW = Math.max(1, Math.round((targetW * maxDimension) / targetH));
          targetH = maxDimension;
        }
      }

      let primary = file;
      const webpPrimary = await canvasToWebpFile(targetW, targetH, quality, '');
      if (webpPrimary && (wasDownscaled || webpPrimary.size < file.size)) {
        primary = webpPrimary;
      }

      const variants: Record<number, File> = {};
      for (const w of variantWidths) {
        if (!Number.isFinite(w) || w <= 0) continue;
        // Only create a variant when the image is meaningfully wider than w
        if (origW > Math.round(w * 1.05)) {
          const vh = Math.max(1, Math.round((origH * w) / origW));
          const varFile = await canvasToWebpFile(w, vh, 0.80, `_w${w}`);
          if (varFile && varFile.size < primary.size) {
            variants[w] = varFile;
          }
        }
      }

      return { primary, variants };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return { primary: file, variants: {} };
  }
}

