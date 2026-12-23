import { IMAGES } from '../assets/images';

/**
 * The API stores bundled artwork as "asset:<key>" so the database never contains build-specific hashed paths.
 * Anything else must be a same-origin path (CSP blocks third-party images).
 */
export function resolveImage(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('asset:')) return IMAGES[url.slice(6) as keyof typeof IMAGES];
  return url.startsWith('/') ? url : undefined;
}

const MAX_PHOTO_PX = 900;

/** Downscale a chosen image before upload. */
export function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_PHOTO_PX / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gambar tidak dapat dibaca'));
    };
    img.src = url;
  });
}
