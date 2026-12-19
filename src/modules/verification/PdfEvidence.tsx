import { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Render static page appearances only. No scripting, links, form controls or attachment handlers. */
export default function PdfEvidence({ blob, id, label, loadingLabel, onReady, onError }: {
  blob: Blob; id: string; label: string; loadingLabel: string; onReady: (id: string) => void; onError: () => void;
}) {
  const [rendered,setRendered]=useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = container.current;
    if (!target) return;
    let cancelled = false;
    let task: ReturnType<typeof getDocument> | null = null;
    const timeout = window.setTimeout(() => { if (!cancelled) { onError(); void task?.destroy(); } }, 30_000);
    void (async () => {
      try {
        const bytes=new Uint8Array(await blob.arrayBuffer());
        const decoder=new TextDecoder('latin1');
        if(bytes.length>10_485_760||!decoder.decode(bytes.subarray(0,1024)).includes('%PDF-')||!decoder.decode(bytes.subarray(Math.max(0,bytes.length-1024))).includes('%%EOF'))throw new Error('Incomplete PDF capture.');
        task = getDocument({ data: bytes,
          enableXfa: false, disableFontFace: true, useSystemFonts: true, useWasm: false,
          useWorkerFetch: false, isOffscreenCanvasSupported: false, maxImageSize: 16_000_000, stopAtErrors: true });
        if (cancelled) { await task.destroy(); return; }
        const pdf = await task.promise;
        if (pdf.numPages > 10) throw new Error('Document exceeds the secure preview page limit.');
        for (let number = 1; number <= pdf.numPages; number++) {
          if (cancelled) return;
          const page = await pdf.getPage(number);
          const natural = page.getViewport({ scale: 1 });
          if (natural.width <= 0 || natural.height <= 0) throw new Error('Invalid page dimensions.');
          const viewport = page.getViewport({ scale: Math.min(1.5, 1200 / natural.width, 1600 / natural.height) });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${label} · ${number} / ${pdf.numPages}`);
          target.appendChild(canvas);
          await page.render({ canvas, viewport }).promise;
          page.cleanup();
        }
        if (!cancelled) { window.clearTimeout(timeout); await task.destroy(); task=null; if(!cancelled){setRendered(true);onReady(id);} }
      } catch { if (!cancelled) onError(); }
    })();
    return () => {
      cancelled = true; window.clearTimeout(timeout); void task?.destroy();
      for (const canvas of target.querySelectorAll('canvas')) { canvas.width = 0; canvas.height = 0; }
      target.replaceChildren();
    };
  }, [blob, id, label, onReady, onError]);
  return <>{!rendered&&<p role="status">{loadingLabel}</p>}<div ref={container} className="verification-pdf-pages"/></>;
}
