import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs";

(globalThis as Record<string, any>).pdfjsWorker = pdfjsWorker;
