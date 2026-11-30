'use client';
import { useEffect, useRef, useState } from 'react';
import { designImageUrl } from '@/lib/designs/image';

/** Design picture from Google Drive. Missing or broken pictures show a "ไม่มีรูป" box and never break the page. */
export default function DesignThumb({ fileId, designId, className = 'h-12 w-12', eager, link }: {
  fileId: string | null | undefined; designId: string; className?: string; eager?: boolean; link?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const src = designImageUrl(fileId);
  useEffect(() => setBroken(false), [src]);
  // An image that failed before hydration never fires onError in React: check it once mounted.
  useEffect(() => { const el = ref.current; if (el?.complete && el.naturalWidth === 0) setBroken(true); }, [src]);
  if (!src || broken) {
    return <span className={`${className} grid shrink-0 place-items-center rounded-md border border-dashed border-slate-300 text-center text-[10px] leading-tight text-slate-400`}>ไม่มีรูป</span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img ref={ref} src={src} alt={`ลาย ${designId}`} loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer"
    onError={() => setBroken(true)} className={`${className} shrink-0 rounded-md border border-slate-200 bg-white object-contain`} />;
  return link ? <a href={designImageUrl(fileId, 1600)!} target="_blank" rel="noreferrer" title={`ดูรูปลาย ${designId}`} className="shrink-0">{img}</a> : img;
}
