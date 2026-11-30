type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Reads every row by paging with .range(from, to); PostgREST caps a single response (1000 rows by default). */
export async function fetchAll<T>(query: (from: number, to: number) => Page<T>, pageSize = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await query(from, from + pageSize - 1);
    if (error) throw new Error(`โหลดข้อมูลไม่สำเร็จ: ${error.message}`);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) return out;
  }
}
