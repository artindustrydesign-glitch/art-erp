'use client';
import { useEffect, useState } from 'react';
import { designImageUrl } from '@/lib/designs/image';

/**
 * Design picture from Google Drive. Missing or broken pictures show a "ไม่มีรูป" box and never break the page.
 * The <img> is rendered only after mount, so React's onError is always attached (an image that failed before
 * hydration would otherwise never report it).
 */
export default function DesignThumb({ fileId, designId, className = 'h-12 w-12', eager, link, bare }: {
  fileId: string | null | undefined; designId: string; className?: string; eager?: boolean; link?: boolean; bare?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [broken, setBroken] = useState(false);
  const src = designImageUrl(fileId);
  useEffect(() => setMounted(true), []);
  useEffect(() => setBroken(false), [src]);
  const frame = bare ? '' : 'rounded-md border';
  if (!src || broken) {
    return <span className={`${className} ${frame} grid shrink-0 place-items-center border-dashed border-slate-300 text-center text-[10px] leading-tight text-slate-400`}>ไม่มีรูป</span>;
  }
  if (!mounted) return <span className={`${className} ${frame} block shrink-0 border-slate-200 bg-slate-50`} aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={src} alt={`ลาย ${designId}`} loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer"
    onError={() => setBroken(true)} className={`${className} ${frame} shrink-0 border-slate-200 bg-white object-contain`} />;
  return link ? <a href={designImageUrl(fileId, 1600)!} target="_blank" rel="noreferrer" title={`ดูรูปลาย ${designId}`} className="shrink-0">{img}</a> : img;
}
