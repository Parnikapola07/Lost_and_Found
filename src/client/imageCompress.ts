/**
 * Client-side image validation, resizing (max 800px longest side),
 * and JPEG compression (< 300 KB) before upload.
 */

import { CONFIG } from '../config/index.js';

export async function compressImageFile(file: File): Promise<string> {
  const allowed = CONFIG.validation.allowedImageMimeTypes as readonly string[];
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported image format. Please choose a JPEG, PNG, or WebP photo.');
  }
  if (file.size > CONFIG.validation.maxRawImageBytes) {
    throw new Error('Image exceeds the 5 MB raw upload limit.');
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image file.'));
      el.src = imageUrl;
    });

    const maxSide = 800;
    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;
    if (targetW > maxSide || targetH > maxSide) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * maxSide) / targetW);
        targetW = maxSide;
      } else {
        targetW = Math.round((targetW * maxSide) / targetH);
        targetH = maxSide;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, targetW);
    canvas.height = Math.max(1, targetH);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > CONFIG.validation.maxCompressedImageBytes * 1.33 && quality > 0.3) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
