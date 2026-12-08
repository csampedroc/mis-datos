import { useEffect, useRef, useState } from 'preact/hooks';
import { track } from '../lib/analytics';
import { todayIso } from '../lib/dates';
import {
  defaultWatermarkText,
  jpegToPdf,
  tilePositions,
  WATERMARK_ANGLE,
  WATERMARK_OPACITY,
  watermarkMetrics,
  watermarkPdf,
} from '../lib/watermark';

type Source = { kind: 'image'; image: HTMLImageElement } | { kind: 'pdf'; bytes: ArrayBuffer };

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function drawImageWithMark(canvas: HTMLCanvasElement, image: HTMLImageElement, text: string) {
  const { naturalWidth: width, naturalHeight: height } = image;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const { fontSize, step } = watermarkMetrics(width);
  ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
  ctx.fillStyle = `rgba(153, 26, 26, ${WATERMARK_OPACITY})`;
  for (const [x, y] of tilePositions(width, height, step)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((WATERMARK_ANGLE * Math.PI) / 180);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}

export default function Watermark() {
  const [source, setSource] = useState<Source | null>(null);
  const [company, setCompany] = useState('');
  const [text, setText] = useState('');
  const [edited, setEdited] = useState(false);
  const [pdfPreview, setPdfPreview] = useState('');
  const [error, setError] = useState('');
  const [inputKey, setInputKey] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!edited) setText(defaultWatermarkText(company, todayIso()));
  }, [company, edited]);

  useEffect(() => {
    if (source?.kind === 'image' && canvasRef.current)
      drawImageWithMark(canvasRef.current, source.image, text);
    if (source?.kind !== 'pdf') return;
    let url = '';
    watermarkPdf(source.bytes, text)
      .then((bytes) =>
        setPdfPreview(
          (url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))),
        ),
      )
      .catch(() =>
        setError('No pudimos leer este PDF. Prueba con una foto o un PDF sin contraseña.'),
      );
    return () => url && URL.revokeObjectURL(url);
  }, [source, text]);

  const onFile = async (event: Event) => {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    setError('');
    setSource(null);
    if (!file) return;
    if (file.type === 'application/pdf')
      return setSource({ kind: 'pdf', bytes: await file.arrayBuffer() });
    if (!['image/jpeg', 'image/png'].includes(file.type))
      return setError('Usa un archivo JPG, PNG o PDF.');
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => (URL.revokeObjectURL(url), setSource({ kind: 'image', image }));
    image.onerror = () => setError('No pudimos abrir esta imagen.');
    image.src = url;
  };

  const clearAll = () => {
    setSource(null);
    setCompany('');
    setEdited(false);
    setPdfPreview('');
    setInputKey(inputKey + 1);
  };

  const saveJpg = () =>
    canvasRef.current!.toBlob(
      (blob) => {
        download(blob!, 'cedula-marca-de-agua.jpg');
        track('watermark_applied');
      },
      'image/jpeg',
      0.92,
    );

  const savePdf = async () => {
    if (source?.kind === 'pdf') {
      download(
        new Blob([(await watermarkPdf(source.bytes, text)) as BlobPart], {
          type: 'application/pdf',
        }),
        'cedula-marca-de-agua.pdf',
      );
    } else {
      const canvas = canvasRef.current!;
      const jpeg = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.92),
      );
      const bytes = await jpegToPdf(await jpeg.arrayBuffer(), canvas.width, canvas.height);
      download(
        new Blob([bytes as BlobPart], { type: 'application/pdf' }),
        'cedula-marca-de-agua.pdf',
      );
    }
    track('watermark_applied');
  };

  return (
    <div>
      <div class="field">
        <label for="w-file">Foto o PDF de tu cédula</label>
        <p class="hint" id="w-file-hint">
          JPG, PNG o PDF (se usa la primera página). El archivo no sale de tu dispositivo.
        </p>
        <input
          key={inputKey}
          id="w-file"
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          onChange={onFile}
          aria-describedby="w-file-hint"
        />
      </div>
      <div class="field">
        <label for="w-company">Empresa a la que la envías</label>
        <input
          id="w-company"
          type="text"
          autocomplete="off"
          value={company}
          onInput={(e) => setCompany(e.currentTarget.value)}
        />
      </div>
      <div class="field">
        <label for="w-text">Texto de la marca de agua</label>
        <input
          id="w-text"
          type="text"
          autocomplete="off"
          value={text}
          onInput={(e) => (setEdited(true), setText(e.currentTarget.value))}
        />
      </div>
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}

      <div class="watermark-preview" aria-live="polite">
        {source?.kind === 'image' && (
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Vista previa de tu cédula con marca de agua"
          />
        )}
        {source?.kind === 'pdf' && pdfPreview && (
          <iframe src={pdfPreview} title="Vista previa del PDF con marca de agua" />
        )}
      </div>

      {source && (
        <div class="actions">
          {source.kind === 'image' && (
            <button type="button" onClick={saveJpg}>
              Descargar JPG
            </button>
          )}
          <button
            type="button"
            class={source.kind === 'image' ? 'secondary' : ''}
            onClick={savePdf}
          >
            Descargar PDF
          </button>
          <button type="button" class="secondary" onClick={clearAll}>
            Borrar todo
          </button>
        </div>
      )}
      {source?.kind === 'pdf' && (
        <p class="hint">
          Si tu celular no muestra la vista previa, descarga el PDF para revisarlo.
        </p>
      )}
    </div>
  );
}
