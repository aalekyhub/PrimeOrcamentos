/// <reference types="vite/client" />
import type { PdfTextItem } from './scopePdfParser';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/** Lê o texto (com posição) de cada página. O arquivo não sai do navegador. */
export const readPdfText = async (file: File): Promise<PdfTextItem[][]> => {
  // Carregado só quando alguém importa um PDF, para não pesar a abertura do sistema.
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    const pages: PdfTextItem[][] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      pages.push(
        content.items.flatMap((item) =>
          'str' in item
            ? [{ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height }]
            : []
        )
      );
    }
    return pages;
  } finally {
    await task.destroy();
  }
};
