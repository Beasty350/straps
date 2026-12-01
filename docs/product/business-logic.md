# Business Logic

## Aturan ROM, HR, dan skor

| Metrik | Aturan yang diterapkan |
| --- | --- |
| ROM | Sudut dihitung dari landmark. Reset menginisialisasi statistik pengukuran. Kalibrasi offset nol terhadap postur referensi belum tersedia. |
| Zona HR | Jika tersedia sampel dan tanggal lahir, server memperkirakan HR maksimum dengan `208 - 0.7 × usia`. Sampel dibagi pada batas 40%, 60%, 75%, 85%, dan 95%. Sampel di bawah 40% memicu peringatan sensor. |
| Durasi zona | Kode memperkirakan menit dari jumlah sampel dibagi 60, sehingga interpretasi bergantung pada laju sampel. |
| Skor form | Skor latihan 0–100. Kategori engine adalah Great Form pada ≥80, Moderate Form pada 50–79, dan Poor Form di bawah 50. |
| Skor gait | Heuristik DGI pada kode dibatasi 0–3. Skor mobilitas terpadu 0–100 belum tersedia. |

Zona HR dipakai untuk ringkasan sesi. Batas intensitas klinis dan kriteria penghentian latihan tetap perlu ditetapkan dalam protokol asesmen.
