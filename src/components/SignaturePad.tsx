import { useEffect, useRef, useState } from 'preact/hooks';

interface Props {
  onChange: (png: string | null) => void;
}

const PEN_INK = '#000';
const PEN_WIDTH = 2.5;

export default function SignaturePad({ onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const [used, setUsed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = PEN_WIDTH;
    ctx.lineCap = 'round';
    ctx.strokeStyle = PEN_INK;
  }, []);

  const point = (event: PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top] as const;
  };

  const start = (event: PointerEvent) => {
    if (used) return;
    drawing.current = true;
    canvasRef.current!.setPointerCapture(event.pointerId);
    const ctx = canvasRef.current!.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(...point(event));
  };

  const move = (event: PointerEvent) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext('2d')!;
    ctx.lineTo(...point(event));
    ctx.stroke();
    setHasInk(true);
  };

  const clear = () => {
    const canvas = canvasRef.current!;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
    setUsed(false);
    onChange(null);
  };

  const use = () => {
    onChange(canvasRef.current!.toDataURL('image/png'));
    setUsed(true);
  };

  return (
    <div class="signature card">
      <p id="signature-help" class="hint">
        La firma dibujada sirve si la empresa la pide. Para reclamar ante la SPDP necesitarás firmar
        a mano el documento impreso (o usar firma electrónica, si la tienes).
      </p>
      <canvas
        ref={canvasRef}
        aria-label="Área para dibujar tu firma con el dedo o el ratón"
        aria-describedby="signature-help"
        role="img"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <div class="actions">
        <button type="button" class="secondary" onClick={clear}>
          Borrar
        </button>
        <button type="button" onClick={use} disabled={!hasInk || used}>
          Usar
        </button>
      </div>
      {used && (
        <p class="success" role="status">
          Firma lista: se añadirá al PDF.
        </p>
      )}
    </div>
  );
}
