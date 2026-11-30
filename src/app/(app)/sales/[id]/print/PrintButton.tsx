'use client';
export default function PrintButton() {
  return <button className="rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white" onClick={() => window.print()}>พิมพ์ / บันทึกเป็น PDF</button>;
}
