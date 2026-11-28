import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

export function QrCodeBox({ value, size = 168 }: QrCodeBoxProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: size,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div
      className="inline-flex items-center justify-center rounded-xl bg-white p-3 border border-slate-200 dark:border-slate-700"
      style={{ width: size + 24, height: size + 24 }}
      aria-label={`QR pairing code for ${value}`}
    >
      {svgMarkup ? (
        <div
          className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div className="w-full h-full bg-slate-100 rounded-lg animate-pulse" />
      )}
    </div>
  );
}
