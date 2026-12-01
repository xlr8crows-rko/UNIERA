export interface PreparedFilePayload {
  bodyPayload: {
    base64Data?: string;
    mimeType?: string;
    textContent?: string;
    fileName: string;
  };
  previewUrl?: string;
  kind: 'image' | 'pdf' | 'text';
}

const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|tex|log|rtf)$/i;
const IMAGE_EXTENSIONS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageIfNeeded(
  dataUrl: string,
  mimeType: string,
  fileSize: number
): Promise<{ dataUrl: string; base64Data: string; mimeType: string }> {
  const rawBase64 = dataUrl.split(',')[1] ?? '';

  // Skip canvas re-encoding for small PNG/JPEG/WebP or non-standard image types like HEIC
  const canvasSupported =
    mimeType === 'image/png' || mimeType === 'image/jpeg' || mimeType === 'image/webp';
  if (!canvasSupported) {
    return { dataUrl, base64Data: rawBase64, mimeType };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1920;
      const needsResize = img.width > maxDim || img.height > maxDim || fileSize > 1_200_000;
      if (!needsResize) {
        resolve({ dataUrl, base64Data: rawBase64, mimeType });
        return;
      }

      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl, base64Data: rawBase64, mimeType });
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outMime = 'image/jpeg';
      const compressedUrl = canvas.toDataURL(outMime, 0.86);
      const compressedBase64 = compressedUrl.split(',')[1] ?? rawBase64;
      resolve({
        dataUrl: compressedUrl,
        base64Data: compressedBase64,
        mimeType: outMime,
      });
    };
    img.onerror = () => resolve({ dataUrl, base64Data: rawBase64, mimeType });
    img.src = dataUrl;
  });
}

export async function prepareFileForAI(file: File): Promise<PreparedFilePayload> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isText = file.type.startsWith('text/') || TEXT_EXTENSIONS.test(file.name);

  if (isText) {
    const textContent = await file.text();
    if (!textContent.trim()) {
      throw new Error('The selected text file appears to be empty.');
    }
    return {
      bodyPayload: { textContent, fileName: file.name },
      kind: 'text',
    };
  }

  const isPdf = file.type === 'application/pdf' || ext === 'pdf';
  if (isPdf) {
    if (file.size > 16 * 1024 * 1024) {
      throw new Error('PDF exceeds 16 MB. Please upload a smaller PDF or split chapters.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const base64Data = dataUrl.split(',')[1] ?? '';
    if (!base64Data) {
      throw new Error('Could not encode PDF contents.');
    }
    return {
      bodyPayload: { base64Data, mimeType: 'application/pdf', fileName: file.name },
      kind: 'pdf',
    };
  }

  const inferredImageMime =
    (file.type.startsWith('image/') ? file.type : undefined) ?? IMAGE_EXTENSIONS[ext];
  if (inferredImageMime) {
    const rawUrl = await readFileAsDataUrl(file);
    const compressed = await compressImageIfNeeded(rawUrl, inferredImageMime, file.size);
    if (!compressed.base64Data) {
      throw new Error('Could not read image contents.');
    }
    return {
      bodyPayload: {
        base64Data: compressed.base64Data,
        mimeType: compressed.mimeType,
        fileName: file.name,
      },
      previewUrl: compressed.dataUrl,
      kind: 'image',
    };
  }

  throw new Error(
    `Unsupported file format (${file.name}). Please upload an image (PNG/JPG/WebP), PDF, or text file (TXT/MD/CSV).`
  );
}
