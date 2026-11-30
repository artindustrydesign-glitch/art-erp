'use client';
import { useState } from 'react';

/** Waits (max 5 s) for the design pictures to finish loading so they appear on paper, then opens the print dialog. */
export default function PrintButton() {
  const [waiting, setWaiting] = useState(false);
  const print = async () => {
    setWaiting(true);
    const pending = [...document.images].filter(i => !i.complete);
    await Promise.race([
      Promise.all(pending.map(i => new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))),
      new Promise(r => setTimeout(r, 5000)),
    ]);
    // let "ไม่มีรูป" boxes for failed pictures render before the print snapshot
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    setWaiting(false);
    window.print();
  };
  return (
    <button className="rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-60" disabled={waiting} onClick={print}>
      {waiting ? 'กำลังโหลดรูปลาย…' : 'พิมพ์ / บันทึกเป็น PDF'}
    </button>
  );
}
