// 사용자가 선택한 파일에서 텍스트만 추출합니다. PDF 뷰어, 주석, 링크, 스크립트는 실행하지 않습니다.
const REVIEW_PDF = (() => {
  const MAX_BYTES = 20 * 1024 * 1024, MAX_PAGES = 200, MAX_CHARS = 500000;
  const asset = new URL('vendor/pdfjs/pdfjs-data.js', document.currentScript.src).href;
  const loadError = 'PDF 읽기 도구를 열지 못했습니다. 사이트 폴더 전체와 최신 브라우저를 사용해 주세요.';
  class Notice extends Error {}
  let pending, busy = false;

  function moduleUrl(source) {
    return URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  }

  // file://에서는 외부 모듈과 워커를 직접 불러올 수 없어 로컬 번들로 Blob URL을 만듭니다.
  function loadLibrary() {
    if (pending) return pending;
    pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = asset;
      script.onerror = () => { script.remove(); reject(new Notice(loadError)); };
      script.onload = async () => {
        script.remove();
        const data = globalThis.PATENT_PDFJS_DATA;
        delete globalThis.PATENT_PDFJS_DATA;
        let url;
        try {
          if (data?.version !== '6.5.438') throw new Error();
          url = moduleUrl(data.main);
          const lib = await import(url);
          if (lib.version !== data.version) throw new Error();
          resolve({ lib, workerSource: data.worker, cmaps: data.cmaps });
        } catch { reject(new Notice(loadError)); }
        finally { if (url) URL.revokeObjectURL(url); }
      };
      document.head.append(script);
    }).catch(err => { pending = null; throw err; });
    return pending;
  }

  async function extract(pdf) {
    if (pdf.numPages > MAX_PAGES) throw new Notice('PDF는 200쪽까지 읽을 수 있습니다. 필요한 쪽만 나눠 주세요.');
    const pages = [];
    let size = 0, items = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const reader = page.streamTextContent().getReader();
      const chunks = [];
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          for (const item of value.items) {
            if (typeof item.str !== 'string') continue;
            const part = item.str + (item.hasEOL ? '\n' : '');
            size += part.length;
            if (size > MAX_CHARS || ++items > MAX_CHARS) {
              throw new Notice('PDF 본문은 50만 자까지 읽을 수 있습니다. 필요한 부분만 나눠 주세요.');
            }
            if (part) chunks.push(part);
          }
        }
      } finally {
        reader.releaseLock();
        page.cleanup();
      }
      const text = chunks.join('').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
      if (text) {
        if (pages.length) size += 2;
        pages.push(text);
      }
    }
    const text = pages.join('\n\n');
    if (text.length > MAX_CHARS) throw new Notice('PDF 본문은 50만 자까지 읽을 수 있습니다. 필요한 부분만 나눠 주세요.');
    if (!/[\p{L}\p{N}]/u.test(text)) {
      throw new Notice('읽을 수 있는 본문이 없습니다. 스캔본은 문자 인식(OCR) 후 다시 선택해 주세요.');
    }
    return text;
  }

  async function read(file) {
    if (busy) throw new Notice('이전 PDF를 읽고 있습니다. 잠시 후 다시 시도해 주세요.');
    if (!file?.size || typeof file.arrayBuffer !== 'function') throw new Notice('내용이 있는 PDF 파일을 선택해 주세요.');
    if (file.size > MAX_BYTES) throw new Notice('PDF는 20MB까지 읽을 수 있습니다. 파일을 나눠 주세요.');
    busy = true;
    let port, worker, task, url, timer;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (!new TextDecoder().decode(data.subarray(0, 1024)).includes('%PDF-')) throw new Notice('PDF 파일의 형식을 확인해 주세요.');
      const { lib, workerSource, cmaps } = await loadLibrary();
      url = moduleUrl(workerSource);
      // 일부 브라우저는 file:// 또는 오프라인 모드에서 Blob 워커를 차단한다.
      // 워커의 준비 메시지가 오지 않으면 동일한 로컬 PDF.js 모듈을 메인 스레드에서 사용한다.
      const started = !globalThis.pdfjsWorker?.WorkerMessageHandler && await new Promise(resolve => {
        const wait = setTimeout(() => resolve(false), 4000);
        const done = value => { clearTimeout(wait); resolve(value); };
        try {
          port = new Worker(url, { type: 'module', name: 'patent-pdf' });
          port.onmessage = () => done(true);
          port.onerror = e => { e.preventDefault(); done(false); };
        } catch { done(false); }
      });
      if (started) {
        port.onmessage = null;
        worker = new lib.PDFWorker({ port, verbosity: 0 });
      } else {
        port?.terminate();
        port = null;
        if (!globalThis.pdfjsWorker?.WorkerMessageHandler) {
          try { await import(url); } catch { throw new Notice(loadError); }
        }
      }
      const failed = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Notice('PDF를 읽는 시간이 길어졌습니다. 필요한 쪽만 나눠 주세요.')), 45000);
        if (port) port.onerror = () => reject(new Notice(loadError));
      });
      // 워커는 파일 바이트와 로컬 문자표만 사용합니다. 주소나 외부 폰트 경로를 넘기지 않습니다.
      class LocalData {
        async fetch({ kind, filename }) {
          if (kind !== 'cMapUrl' || !Object.hasOwn(cmaps, filename)) throw new Error('Unsupported PDF resource');
          return Uint8Array.from(atob(cmaps[filename]), c => c.charCodeAt(0));
        }
      }
      task = lib.getDocument({
        data, worker, BinaryDataFactory: LocalData, useWorkerFetch: false, cMapPacked: true,
        isEvalSupported: false, useWasm: false, enableXfa: false, disableFontFace: true,
        useSystemFonts: true, disableWorkerRendering: true, isOffscreenCanvasSupported: false,
        isImageDecoderSupported: false, maxImageSize: 0, disableRange: true, disableStream: true,
        disableAutoFetch: true, verbosity: 0
      });
      const text = await Promise.race([task.promise.then(extract), failed]);
      return { name: file.name || '문서.pdf', text };
    } catch (error) {
      if (error instanceof Notice) throw error;
      if (error?.name === 'PasswordException') throw new Notice('암호로 보호된 PDF입니다. 암호를 해제한 파일을 선택해 주세요.');
      throw new Notice('PDF를 읽지 못했습니다. 파일이 손상되지 않았는지 확인해 주세요.');
    } finally {
      clearTimeout(timer);
      // 중단한 문서의 응답을 기다리지 않고 워커까지 종료합니다.
      task?.destroy().catch(() => {});
      worker?.destroy();
      port?.terminate();
      if (url) URL.revokeObjectURL(url);
      busy = false;
    }
  }

  return { read };
})();
