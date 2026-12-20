/**
 * Client-side image compression for Owner Profile Photos and Custom Payment QR images.
 * Keeps images crisp while staying compact (< 80 KB) for Firestore Spark-tier storage.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: { maxSizePx: number; mimeType?: 'image/jpeg' | 'image/png'; quality?: number }
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file is too large (maximum 10 MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image format.'));
    el.src = dataUrl;
  });

  const { maxSizePx, mimeType = 'image/jpeg', quality = 0.85 } = options;
  const scale = Math.min(1, maxSizePx / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable.');
  }

  // Paint white backdrop for transparent PNGs so QR codes & avatars stay crisp
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL(mimeType, quality);
}
