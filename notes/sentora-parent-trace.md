# Sentora: jejak induk + perbandingan farm plan

## Jejak induk Sentora Curator — sejauh snapshot memungkinkan

Snapshot (`input/snapshot.json`, per 14 Nov 2026) hanya punya kolom:
slug, name, category, chains, tvl_usd, change_7d, mcap_usd, listed_at,
gecko_id, symbol. **Tidak ada kolom parent** — model sendiri mendokumentasikan
ini (`possible_parent`: "parentProtocol is not one of the snapshot's fields").

Pencarian di semua 758 protokol untuk `sentora`, `intotheblock`,
`into-the-block`, `trident`:

- Satu-satunya yang cocok adalah `sentora-curator` itu sendiri.
- Tidak ada baris induk di snapshot, tidak ada baris lain yang berbagi
  namanya, dan tidak ada baris yang jelas-jelas induknya.
- Sentora tidak mencatat token (mcap, gecko_id, symbol semuanya null),
  jadi lolos uji kelayakan snapshot itu sendiri. Terdaftar 2025-10-03,
  umur 407 hari, TVL $2.757.585.593, kategori Risk Curators.

Status di board: **bukan watchlist** (berbeda dengan Steakhouse dan
Gauntlet yang keduanya watchlist), TVL di atas floor $50M, jadi
`possible_parent: true` dan badge "verify parent" tampil.

**Apakah hubungan induk memengaruhi kelayakan?** Dari snapshot: tidak ada
hubungan induk yang terbukti, jadi tidak ada yang mengubah kelayakannya
menurut aturan snapshot. Seandainya ada induk yang tokennya sudah
diperdagangkan, pertanyaannya adalah apakah Sentora peluncuran yang
independen atau produk dari induk itu — tapi itu hipotesis, bukan fakta
snapshot. Kedekatan TVL dengan Steakhouse ($2,758M vs $2,754M) bukan bukti
hubungan: chain utamanya beda (Sentora Ethereum; Steakhouse Base) dan
tidak ada slug atau nama yang sama.

**Bukti yang masih kurang** (tidak bisa dijawab snapshot):

1. Kolom parent di data (mis. pemetaan parent DefiLlama).
2. Apakah TVL Sentora juga dihitung di bawah slug protokol lain
   (pemeriksaan hitung ganda).
3. Pernyataan protokol sendiri soal independensinya.

Penanganan yang benar di board: flag "verify parent", bukan menganggap
independen dan bukan mendiskualifikasi barisnya.

## Perbandingan farm plan — Steakhouse / Sentora / Gauntlet

Ketiganya satu kategori (Risk Curators), satu tier TVL (≥ $1B → modal
$150), satu tier umur (≥ 365 hari → hold 30 hari). Hasilnya:

| Langkah | Steakhouse | Sentora | Gauntlet |
|---|---|---|---|
| 1. Wallet baru | sama persis | sama persis | sama persis |
| 2. Aksi utama | vault, chain Base | vault, chain Ethereum | vault, chain Base |
| 3. Aksi mingguan | **direvisi** (lihat bawah) | **direvisi** | **direvisi** |
| 4. Hold 30 hari | sama persis | sama persis | sama persis |
| 5. Verifikasi rewards page | sama persis | sama persis | sama persis |
| 6. Farm log | sama persis | sama persis | sama persis |

Langkah 2 sudah spesifik dari fakta snapshot (nama + chain pertama).
Langkah 1, 4, 5, 6 memang generik dan tidak ada fakta protokol di snapshot
yang membuatnya lebih spesifik — langkah 5 malah sengaja generik ("cek
halaman rewards protokol sendiri") karena snapshot tidak mencatat program
poin atau yield apa pun.

**Satu-satunya revisi:** langkah 3. Sebelumnya, ketiga plan menulis
"a deposit, a borrow, a swap or a vote" — padahal vault kurator tidak
punya borrow, swap, atau vote untuk farmer. Fakta kategori (Risk
Curators → produk vault) mendukung penyempitan ini. Langkah 3 baru untuk
semua 52 baris kurator di board:

> "Once a week, check the vault position and add a small top-up only if
> you plan to increase the deposit. Cost: no fee to check; about $2 of
> gas if you top up. Time: 10 minutes a week."

146 baris non-kurator tidak berubah.
