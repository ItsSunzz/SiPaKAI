const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatIsoToIndoDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = BULAN_ID[m - 1];
  if (!monthName) return isoDate;
  return `${d} ${monthName} ${y}`;
}

export function parseIndoOrIsoToIso(raw) {
  if (!raw) return new Date().toISOString().split('T')[0];
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const indoMatch = str.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (indoMatch) {
    const day = Number(indoMatch[1]);
    const monthIdx = BULAN_ID.findIndex(
      (b) => b.toLowerCase() === indoMatch[2].toLowerCase()
    );
    const year = Number(indoMatch[3]);
    if (monthIdx >= 0 && day >= 1 && day <= 31) {
      return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return new Date().toISOString().split('T')[0];
}

/**
 * Ekstrak bulan & tahun dari format nomor referensi (mis. 0001/12/2026 atau PMH/0001/12/2026).
 */
export function parseRefMonthYear(refNumber) {
  if (!refNumber) return null;
  const match = String(refNumber).trim().match(/^(?:[A-Z0-9_-]+\/)?\d+\/(\d{2})\/(\d{4})$/i);
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  return { month, year };
}

/**
 * Sesuaikan tanggal ISO (YYYY-MM-DD) agar bulan & tahunnya selaras dengan bulan & tahun pada No. Ref.
 */
export function syncIsoDateWithRef(currentIsoDate, refNumber) {
  const refMY = parseRefMonthYear(refNumber);
  if (!refMY) return currentIsoDate;

  const baseIso = /^\d{4}-\d{2}-\d{2}$/.test(currentIsoDate || '')
    ? currentIsoDate
    : new Date().toISOString().split('T')[0];

  const [curY, curM, curD] = baseIso.split('-').map(Number);
  if (curY === refMY.year && curM === refMY.month) {
    return baseIso;
  }

  const maxDayInMonth = new Date(refMY.year, refMY.month, 0).getDate();
  const safeDay = Math.min(curD || 1, maxDayInMonth);
  return `${refMY.year}-${String(refMY.month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}
