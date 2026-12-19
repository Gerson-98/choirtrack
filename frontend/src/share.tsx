import { useEffect, useRef, useState } from 'react';
import { Toast } from './ui';

/** Logo de WhatsApp (lucide no lo incluye) */
export function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.23 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.16.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}

/**
 * Prepara la imagen con antelación (cuando cambian los datos).
 * Así el botón puede compartir al instante dentro del toque del usuario:
 * en iPhone, compartir después de un `await` largo es rechazado.
 */
export function usePreparedImage(build: () => Promise<Blob | null>, key: string, enabled: boolean) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preparing, setPreparing] = useState(false);
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    setBlob(null);
    if (!enabled) { setPreparing(false); return; }
    let cancelled = false;
    setPreparing(true);
    const t = setTimeout(async () => {
      try {
        const b = await buildRef.current();
        if (!cancelled) setBlob(b);
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setPreparing(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [key, enabled]);

  return { blob, preparing };
}

type ShareResult = 'shared' | 'copied' | 'downloaded' | 'cancelled';

function openWhatsAppText(text: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

async function shareImage(blob: Blob, filename: string, text: string): Promise<ShareResult> {
  const file = new File([blob], filename, { type: 'image/png' });

  // Celular: abre el menú de compartir del sistema (WhatsApp aparece ahí) con la imagen adjunta.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
      // Si el sistema la rechaza, seguimos con el plan B.
    }
  }

  // Computadora: copia la imagen y abre WhatsApp Web para pegarla en el chat.
  try {
    if (navigator.clipboard && 'ClipboardItem' in window) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      openWhatsAppText(text);
      return 'copied';
    }
  } catch (e) {
    console.error(e);
  }

  // Último recurso: descarga la imagen y abre WhatsApp para adjuntarla.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  openWhatsAppText(text);
  return 'downloaded';
}

const NOTES: Record<Exclude<ShareResult, 'cancelled' | 'shared'>, string> = {
  copied: 'Imagen copiada. Pégala en el chat de WhatsApp (Ctrl+V).',
  downloaded: 'Imagen descargada. Adjúntala en el chat de WhatsApp.',
};

export function WhatsAppButton({ blob, preparing, filename, text, className = '' }: {
  blob: Blob | null; preparing: boolean; filename: string; text: string; className?: string;
}) {
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  const onClick = async () => {
    if (!blob) return;
    const r = await shareImage(blob, filename, text);
    if (r === 'copied' || r === 'downloaded') setNote(NOTES[r]);
  };

  return (
    <>
      <button className={`btn btn-wa ${className}`} onClick={onClick} disabled={!blob}
        aria-label={preparing ? 'Preparando imagen para WhatsApp' : 'Compartir imagen por WhatsApp'}
        title="Compartir por WhatsApp" aria-busy={preparing}>
        <WhatsAppIcon size={26} />
      </button>
      {note && <Toast kind="ok">{note}</Toast>}
    </>
  );
}
