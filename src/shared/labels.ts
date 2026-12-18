/**
 * Label tampilan (bukan aturan bisnis). Disalin dari App.html agar teks yang
 * dilihat pengguna sama. Nilai enum datang dari kontrak API.
 */
export const APP_TITLE = 'Tracker Pengecekan Lokasi KDKMP';

/** OL_LBL_: nilai Outlet Status -> label */
export const OL_LBL: Record<string, string> = {
  'Sudah Operasional': 'Sudah Penyaluran',
};
export const olLabel = (v: string) => OL_LBL[v] ?? v;
