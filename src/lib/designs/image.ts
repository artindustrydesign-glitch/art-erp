/** Google Drive thumbnail URL for a design picture (Design Master File_ID). Files are shared "anyone with the link". */
export function designImageUrl(fileId: string | null | undefined, width = 400): string | null {
  const id = fileId?.trim();
  return id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}` : null;
}
