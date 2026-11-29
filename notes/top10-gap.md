# Jarak ke top 10 — token-radar-01

Pengamatan: **Sabtu 29 Nov 2026, 09:51:32 WIB (02:51:32 UTC)**.
Sumber: `GET https://make.fun/api/competitions/token-radar-01/leaderboard`
(22.402 entri pada saat itu) dan status pemilik lewat
`node token-radar-01-kit/cli/makefun.mjs status --submission 01a224bd-334d-7406-b50e-443abb4d49de`.

## Kita — "Graceful Eclipse" (@seans)

| Ukuran | Nilai |
|---|---|
| Peringkat keseluruhan | 1808 dari 22.402 |
| **Peringkat hadiah** | **1784** |
| Skor judge (fase dev) | 0,936619 |
| Interval 90% | 0,919810 – 0,953428 |
| Duel | 20 (20 menang, 0 seri, 0 kalah) |
| Stage | scored, hasil akhir belum diputuskan |

## Peringkat hadiah ke-10 — @sudhan

Judul: "Token Radar: fitted launch pricing, 66 farm plans, a KPI strip and
every one of 758 protocols accounted for" (diterima 18 Nov 2026).

| Ukuran | Nilai |
|---|---|
| Peringkat keseluruhan / hadiah | 10 / 10 |
| Skor judge (fase dev) | 0,962052 |
| Interval 90% | 0,949612 – 0,974492 |
| Duel | **belum diketahui** — leaderboard tidak menampilkan jumlah duel per entri, dan endpoint status hanya bisa dibaca pemilik entri itu sendiri |

Peringkat hadiah ke-1 (@kiencx): skor 0,966767 (interval 0,955228–0,977049).

## Jaraknya

- Selisih skor ke peringkat hadiah ke-10: **0,025433** (0,962052 − 0,936619).
- Interval 90% kita (atas 0,953428) masih bersinggungan dengan interval
  bawah peringkat ke-10 (0,949612) — jaraknya belum terpisah penuh secara
  statistik, tapi estimasi titiknya masih di bawah.
- Papan masih bergerak: 22.392 entri pukul 09:42 WIB menjadi 22.402 pukul
  09:51 WIB. Peringkat dan skor bisa berubah setiap ada duel baru.
- Target top 10 berarti skor judge kira-kira 0,962 atau lebih — dan naik,
  karena entri baru terus masuk sampai 14 Des 2026 10:00 UTC.

## Yang masih dipantau

Cron `token-radar-01-grading-watch` (tiap 2 jam) tetap memantau submission
aktif 01a224bd-334d-7406-b50e-443abb4d49de dan hanya memberi kabar kalau ada
perubahan stage / skor / peringkat / hasil akhir.
