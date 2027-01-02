import type { StoreSettings } from '../types';
import {
  buildCloudinaryUploadUrl,
  formatCloudinaryUploadError,
  inferProductImageMimeType,
  isValidCloudinaryIdentifier,
  validateProductImageFile,
} from '../utils/commerce';

export type CloudinaryUploadFolder =
  | 'products'
  | 'brand'
  | 'banners'
  | 'categories'
  | 'social';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
  source: 'settings' | 'env' | 'none';
  configured: boolean;
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
}

function readEnvValue(key: 'VITE_CLOUDINARY_CLOUD_NAME' | 'VITE_CLOUDINARY_UPLOAD_PRESET'): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (env?.[key] || '').trim();
  } catch {
    return '';
  }
}

/**
 * Resolves public unsigned Cloudinary settings (never accepts API keys or secrets).
 * Priority: Admin Store Settings (Firestore) > Vite public environment variables.
 */
export function resolveCloudinaryConfig(
  settings?: Partial<Pick<StoreSettings, 'cloudinaryCloudName' | 'cloudinaryUploadPreset'>>
): CloudinaryConfig {
  const settingsCloud = (settings?.cloudinaryCloudName || '').trim();
  const settingsPreset = (settings?.cloudinaryUploadPreset || '').trim();

  if (
    settingsCloud &&
    settingsPreset &&
    isValidCloudinaryIdentifier(settingsCloud) &&
    isValidCloudinaryIdentifier(settingsPreset)
  ) {
    return {
      cloudName: settingsCloud,
      uploadPreset: settingsPreset,
      source: 'settings',
      configured: true,
    };
  }

  const envCloud = readEnvValue('VITE_CLOUDINARY_CLOUD_NAME');
  const envPreset = readEnvValue('VITE_CLOUDINARY_UPLOAD_PRESET');

  if (
    envCloud &&
    envPreset &&
    isValidCloudinaryIdentifier(envCloud) &&
    isValidCloudinaryIdentifier(envPreset)
  ) {
    return {
      cloudName: envCloud,
      uploadPreset: envPreset,
      source: 'env',
      configured: true,
    };
  }

  return {
    cloudName: settingsCloud || envCloud,
    uploadPreset: settingsPreset || envPreset,
    source: 'none',
    configured: false,
  };
}

export function isCloudinaryConfigured(
  settings?: Partial<Pick<StoreSettings, 'cloudinaryCloudName' | 'cloudinaryUploadPreset'>>
): boolean {
  return resolveCloudinaryConfig(settings).configured;
}

/**
 * Uploads a single validated image (JPG, PNG, WEBP, <= 5 MB) to Cloudinary using
 * an unsigned upload preset. Never sends or stores any Cloudinary API secret.
 */
export function uploadImageToCloudinary(
  file: File,
  folder: CloudinaryUploadFolder,
  options?: {
    settings?: Partial<Pick<StoreSettings, 'cloudinaryCloudName' | 'cloudinaryUploadPreset'>>;
    onProgress?: (percent: number) => void;
  }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const validationError = validateProductImageFile(file);
    if (validationError) {
      reject(new Error(validationError));
      return;
    }

    const config = resolveCloudinaryConfig(options?.settings);
    if (!config.configured) {
      reject(
        new Error(
          'Cloudinary is not configured yet. Open Admin > Store Settings and save your Cloudinary Cloud Name and Unsigned Upload Preset (or set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET).'
        )
      );
      return;
    }

    let endpoint: string;
    try {
      endpoint = buildCloudinaryUploadUrl(config.cloudName);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Invalid Cloudinary configuration.'));
      return;
    }

    const mimeType = inferProductImageMimeType(file) || 'image/jpeg';
    const uploadBlob =
      file.type && file.type.toLowerCase().startsWith('image/')
        ? file
        : new File([file], file.name, { type: mimeType });

    const formData = new FormData();
    formData.append('file', uploadBlob);
    formData.append('upload_preset', config.uploadPreset);
    formData.append('folder', `shoe-box/${folder}`);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.timeout = 45_000;

    xhr.upload.onprogress = (event) => {
      if (options?.onProgress && event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        options.onProgress(pct);
      }
    };

    xhr.onload = () => {
      let parsed: {
        secure_url?: string;
        public_id?: string;
        error?: { message?: string };
      } | null = null;
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed?.secure_url) {
        const url = parsed.secure_url.trim();
        let validHttps = false;
        try {
          const parsedUrl = new URL(url);
          validHttps =
            parsedUrl.protocol === 'https:' &&
            (parsedUrl.hostname === 'res.cloudinary.com' ||
              parsedUrl.hostname.endsWith('.cloudinary.com'));
        } catch {
          validHttps = false;
        }
        if (!validHttps) {
          reject(new Error('Cloudinary returned an unexpected image URL.'));
          return;
        }
        options?.onProgress?.(100);
        resolve(url);
        return;
      }

      const apiMessage =
        parsed?.error?.message || `Cloudinary upload failed with HTTP ${xhr.status}.`;
      reject(new Error(formatCloudinaryUploadError(apiMessage)));
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'Network error while uploading to Cloudinary. Check your internet connection and verify your Cloud Name.'
        )
      );
    };

    xhr.ontimeout = () => {
      reject(new Error('Cloudinary upload timed out. Please try a smaller photo or retry.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload cancelled before completion.'));
    };

    xhr.send(formData);
  });
}
