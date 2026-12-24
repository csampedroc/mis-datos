import { useEffect, useRef, useState } from 'preact/hooks';
import downloadIcon from '../assets/icons/download.svg?raw';
import { track } from '../lib/analytics';
import { todayIso } from '../lib/dates';
import {
  defaultWatermarkText,
  tilePositions,
  WATERMARK_ANGLE,
  WATERMARK_OPACITY,
  WATERMARK_COLOR,
  WATERMARK_TEXT_MAX,
  watermarkMetrics,
  FILE_TOO_LARGE,
  fitWithin,
  MAX_FILE_BYTES,
  MISSING_COMPANY,
  PROTECTED_PDF,
  UNREADABLE_PDF,
} from '../lib/watermark';
import { downloadBlob, MIME } from './files';
import Icon from './Icon';

type Source = { kind: 'image'; image: HTMLImageElement } | { kind: 'pdf'; bytes: ArrayBuffer };

const loadPdf = () => import('../lib/pdf');
const DEGREES_PER_HALF_TURN = 180;
const RADIANS_PER_DEGREE = Math.PI / DEGREES_PER_HALF_TURN;
const JPEG_QUALITY = 0.92;
const IMAGE_TYPES: readonly string[] = [MIME.jpeg, MIME.png];
const CHANNEL_MAX = 255;
const COMPANY_LIST = 'w-companies';
const FILL_RGB = Object.values(WATERMARK_COLOR)
  .map((channel) => Math.round(channel * CHANNEL_MAX))
  .join(', ');

function drawImageWithMark(canvas: HTMLCanvasElement, image: HTMLImageElement, text: string) {
  const [width, height] = fitWithin(image.naturalWidth, image.naturalHeight);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, width, height);
  const { fontSize, step } = watermarkMetrics(width);
  ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
  ctx.fillStyle = `rgba(${FILL_RGB}, ${WATERMARK_OPACITY})`;
  for (const [x, y] of tilePositions(width, height, step)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(WATERMARK_ANGLE * RADIANS_PER_DEGREE);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}

interface Props {
  /** Company of the letter on the same page; its text is then fixed. */
  letterCompany?: string;
  /** Directory names suggested when the company is typed. */
  companyNames?: string[];
  /** Hands the letter a way to build the marked copy, or null while there is none. */
  onCedula?: (build: (() => Promise<File>) | null) => void;
}

const CEDULA_JPG = 'cedula-marca-de-agua.jpg';
const CEDULA_PDF = 'cedula-marca-de-agua.pdf';

export default function Watermark({ letterCompany, companyNames = [], onCedula }: Props) {
  const [source, setSource] = useState<Source | null>(null);
  const [typedCompany, setCompany] = useState('');
  const fromLetter = letterCompany !== undefined;
  const company = letterCompany ?? typedCompany;
  const missingCompany = !company.trim();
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
    loadPdf().then(({ watermarkPdf, ProtectedPdfError }) =>
      watermarkPdf(source.bytes, text)
        .then((bytes) =>
          setPdfPreview(
            (url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME.pdf }))),
          ),
        )
        .catch((error) =>
          setError(error instanceof ProtectedPdfError ? PROTECTED_PDF : UNREADABLE_PDF),
        ),
    );
    return () => url && URL.revokeObjectURL(url);
  }, [source, text]);

  const onFile = async (event: Event) => {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    setError('');
    setSource(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setError(FILE_TOO_LARGE);
    if (file.type === MIME.pdf) return setSource({ kind: 'pdf', bytes: await file.arrayBuffer() });
    if (!IMAGE_TYPES.includes(file.type)) return setError('Usa un archivo JPG, PNG o PDF.');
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
        downloadBlob(blob!, CEDULA_JPG);
        track('watermark_applied');
      },
      MIME.jpeg,
      JPEG_QUALITY,
    );

  const cedulaPdf = async (): Promise<File> => {
    const { jpegToPdf, watermarkPdf } = await loadPdf();
    if (source?.kind === 'pdf') {
      const bytes = await watermarkPdf(source.bytes, text);
      return new File([bytes as BlobPart], CEDULA_PDF, { type: MIME.pdf });
    }
    const canvas = canvasRef.current!;
    const jpeg = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), MIME.jpeg, JPEG_QUALITY),
    );
    const bytes = await jpegToPdf(await jpeg.arrayBuffer(), canvas.width, canvas.height);
    return new File([bytes as BlobPart], CEDULA_PDF, { type: MIME.pdf });
  };

  useEffect(() => {
    onCedula?.(source && !missingCompany && !error ? cedulaPdf : null);
  }, [source, text, missingCompany, error]);

  const savePdf = async () => {
    const file = await cedulaPdf();
    downloadBlob(file, file.name);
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
          accept={[...IMAGE_TYPES, MIME.pdf].join(',')}
          onChange={onFile}
          aria-describedby="w-file-hint"
        />
      </div>
      {fromLetter ? (
        <p class="hint" data-testid="watermark-text">
          {missingCompany ? MISSING_COMPANY : `La marca dirá: «${text}».`}
        </p>
      ) : (
        <>
          <div class="field">
            <label for="w-company">Empresa a la que la envías</label>
            <input
              id="w-company"
              type="text"
              autocomplete="off"
              list={COMPANY_LIST}
              value={typedCompany}
              onInput={(e) => setCompany(e.currentTarget.value)}
            />
            <datalist id={COMPANY_LIST}>
              {companyNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {missingCompany && <p class="hint">{MISSING_COMPANY}</p>}
          </div>
          <div class="field">
            <label for="w-text">Texto de la marca de agua</label>
            <input
              id="w-text"
              type="text"
              autocomplete="off"
              maxLength={WATERMARK_TEXT_MAX}
              value={text}
              onInput={(e) => (setEdited(true), setText(e.currentTarget.value))}
            />
          </div>
        </>
      )}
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

      {source && !missingCompany && (
        <div class="actions">
          {source.kind === 'image' && (
            <button type="button" onClick={saveJpg}>
              <Icon svg={downloadIcon} />
              Descargar la cédula en JPG
            </button>
          )}
          <button
            type="button"
            class={source.kind === 'image' ? 'secondary' : ''}
            onClick={savePdf}
          >
            <Icon svg={downloadIcon} />
            Descargar la cédula en PDF
          </button>
          <button type="button" class="secondary" onClick={clearAll}>
            {fromLetter ? 'Quitar la cédula' : 'Borrar todo'}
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
