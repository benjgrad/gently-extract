import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { AIClient } from '../ai/client';

const DOCUMENT_EXTENSIONS = ['.txt', '.pdf', '.docx'];
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg'];
const SUPPORTED_EXTENSIONS = [...DOCUMENT_EXTENSIONS, ...IMAGE_EXTENSIONS];

const IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const OCR_PROMPT =
  'Extract all text from this document image. Return only the text content, preserving the original layout and structure as much as possible. Do not add commentary.';

export class UnsupportedFileTypeError extends Error {
  constructor(ext: string) {
    super(`Unsupported file type: ${ext}. Supported: ${SUPPORTED_EXTENSIONS.join(', ')}`);
    this.name = 'UnsupportedFileTypeError';
  }
}

export function isImageFile(filename: string): boolean {
  const ext = getExtension(filename);
  return IMAGE_EXTENSIONS.includes(ext);
}

export function isSupportedFile(filename: string): boolean {
  return SUPPORTED_EXTENSIONS.includes(getExtension(filename));
}

export async function extractText(
  buffer: Buffer,
  filename: string,
  aiClient?: AIClient
): Promise<string> {
  const ext = getExtension(filename);

  switch (ext) {
    case '.txt':
      return buffer.toString('utf-8');
    case '.pdf': {
      const result = await pdfParse(buffer);
      return result.text;
    }
    case '.docx': {
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    }
    case '.png':
    case '.jpg':
    case '.jpeg': {
      if (!aiClient) {
        throw new Error('AI client required for image text extraction');
      }
      const mimeType = IMAGE_MIME_TYPES[ext];
      return aiClient.vision(buffer, mimeType, OCR_PROMPT);
    }
    default:
      throw new UnsupportedFileTypeError(ext);
  }
}

function getExtension(filename: string): string {
  return filename.slice(filename.lastIndexOf('.')).toLowerCase();
}
