import fs from 'fs';
import path from 'path';
import { extractText, isSupportedFile, isImageFile, UnsupportedFileTypeError } from '../../src/services/text-extractor';
import { AIClient } from '../../src/ai/client';

const fixturesDir = path.join(__dirname, '..', 'fixtures');

describe('extractText', () => {
  it('extracts text from .txt files as UTF-8', async () => {
    const buffer = fs.readFileSync(path.join(fixturesDir, 'sample.txt'));
    const text = await extractText(buffer, 'sample.txt');
    expect(text).toContain('INVOICE');
    expect(text).toContain('Acme Corp');
  });

  it('extracts text from .pdf files', async () => {
    const buffer = fs.readFileSync(path.join(fixturesDir, 'sample.pdf'));
    const text = await extractText(buffer, 'report.pdf');
    expect(text.trim().length).toBeGreaterThan(0);
  });

  it('extracts text from .docx files', async () => {
    const buffer = fs.readFileSync(path.join(fixturesDir, 'sample.docx'));
    const text = await extractText(buffer, 'document.docx');
    expect(text).toContain('Hello from DOCX');
  });

  it('uses AI client vision for .png files', async () => {
    const mockAiClient: AIClient = {
      chatJSON: jest.fn(),
      vision: jest.fn().mockResolvedValue('Extracted text from image'),
    };
    const buffer = Buffer.from('fake-png-data');
    const text = await extractText(buffer, 'scan.png', mockAiClient);
    expect(text).toBe('Extracted text from image');
    expect(mockAiClient.vision).toHaveBeenCalledWith(buffer, 'image/png', expect.any(String));
  });

  it('uses AI client vision for .jpg files', async () => {
    const mockAiClient: AIClient = {
      chatJSON: jest.fn(),
      vision: jest.fn().mockResolvedValue('OCR result'),
    };
    const buffer = Buffer.from('fake-jpg-data');
    const text = await extractText(buffer, 'photo.jpg', mockAiClient);
    expect(text).toBe('OCR result');
    expect(mockAiClient.vision).toHaveBeenCalledWith(buffer, 'image/jpeg', expect.any(String));
  });

  it('uses AI client vision for .jpeg files', async () => {
    const mockAiClient: AIClient = {
      chatJSON: jest.fn(),
      vision: jest.fn().mockResolvedValue('JPEG OCR result'),
    };
    const buffer = Buffer.from('fake-jpeg-data');
    const text = await extractText(buffer, 'photo.jpeg', mockAiClient);
    expect(text).toBe('JPEG OCR result');
    expect(mockAiClient.vision).toHaveBeenCalledWith(buffer, 'image/jpeg', expect.any(String));
  });

  it('throws when image file has no AI client', async () => {
    const buffer = Buffer.from('fake-jpg-data');
    await expect(extractText(buffer, 'photo.jpg')).rejects.toThrow('AI client required for image text extraction');
  });

  it('throws UnsupportedFileTypeError for unsupported extensions', async () => {
    const buffer = Buffer.from('csv,data');
    await expect(extractText(buffer, 'data.csv')).rejects.toThrow(UnsupportedFileTypeError);
  });

  it('handles case-insensitive extensions', async () => {
    const buffer = fs.readFileSync(path.join(fixturesDir, 'sample.txt'));
    const text = await extractText(buffer, 'DOCUMENT.TXT');
    expect(text).toContain('INVOICE');
  });
});

describe('isSupportedFile', () => {
  it.each(['.txt', '.pdf', '.docx', '.png', '.jpg', '.jpeg'])('returns true for %s', (ext) => {
    expect(isSupportedFile(`file${ext}`)).toBe(true);
  });

  it.each(['.csv', '.xls', '.html', '.md', '.zip'])('returns false for %s', (ext) => {
    expect(isSupportedFile(`file${ext}`)).toBe(false);
  });
});

describe('isImageFile', () => {
  it.each(['.png', '.jpg', '.jpeg'])('returns true for %s', (ext) => {
    expect(isImageFile(`file${ext}`)).toBe(true);
  });

  it.each(['.txt', '.pdf', '.docx', '.csv'])('returns false for %s', (ext) => {
    expect(isImageFile(`file${ext}`)).toBe(false);
  });
});
