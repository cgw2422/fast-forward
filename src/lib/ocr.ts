/**
 * The OCR worker, kept behind one function so the rest of the app never
 * touches Tesseract directly.
 *
 * Everything is served from this origin: the worker script, the WASM core and
 * the English model all live in /public/tesseract. Nothing is fetched from a
 * third party, there is no key and there is no per-scan cost — the engine runs
 * on the device, and the picture never leaves it.
 */

import type { Worker } from 'tesseract.js';

let workerPromise: Promise<Worker> | null = null;

/**
 * One worker for the whole session. Starting it costs a few seconds and a
 * several-megabyte download the first time; after that the browser cache makes
 * it instant, so it is worth keeping alive between scans.
 */
async function getWorker(onProgress?: (ratio: number, label: string) => void): Promise<Worker> {
  if (workerPromise) return workerPromise;

  workerPromise = (async () => {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract',
      langPath: '/tesseract',
      logger: (message: { status: string; progress: number }) => {
        if (!onProgress) return;
        const label =
          message.status === 'loading tesseract core'
            ? 'Loading the reader'
            : message.status === 'loading language traineddata' || message.status === 'loading language model'
              ? 'Loading English'
              : message.status === 'initializing api' || message.status === 'initializing tesseract'
                ? 'Starting up'
                : 'Reading the label';
        onProgress(message.progress, label);
      },
    });

    // A nutrition panel is text and numbers. Narrowing the alphabet stops the
    // engine inventing punctuation out of the panel's rules and borders.
    await worker.setParameters({
      tessedit_char_whitelist:
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,%()/<>- :',
      preserve_interword_spaces: '1',
    });
    return worker;
  })();

  try {
    return await workerPromise;
  } catch (error) {
    // A failed start must not poison every later attempt.
    workerPromise = null;
    throw error;
  }
}

export type OcrResult = { text: string; confidence: number };

/** Reads an already-preprocessed canvas. */
export async function readImage(
  canvas: HTMLCanvasElement,
  onProgress?: (ratio: number, label: string) => void
): Promise<OcrResult> {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(canvas);
  return { text: data.text ?? '', confidence: data.confidence ?? 0 };
}

/** Frees the worker, e.g. when leaving the scanner. */
export async function releaseOcr(): Promise<void> {
  if (!workerPromise) return;
  const pending = workerPromise;
  workerPromise = null;
  try {
    const worker = await pending;
    await worker.terminate();
  } catch {
    // Already gone; nothing to do.
  }
}
