BEGIN;
ALTER TABLE spj ADD COLUMN IF NOT EXISTS estimasi_hari SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE spj ADD COLUMN IF NOT EXISTS estimasi_jam SMALLINT NOT NULL DEFAULT 0;
UPDATE spj SET
  estimasi_hari = 0,
  estimasi_jam = CASE
    WHEN jam_mulai IS NOT NULL AND jam_selesai IS NOT NULL AND jam_selesai > jam_mulai
      THEN LEAST(23, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (jam_selesai - jam_mulai)) / 3600)::int))
    WHEN jam_mulai IS NOT NULL AND jam_selesai IS NOT NULL AND jam_selesai <= jam_mulai
      THEN GREATEST(1, LEAST(23, CEIL(EXTRACT(EPOCH FROM ((jam_selesai - jam_mulai) + interval '24 hours')) / 3600)::int))
    ELSE 1
  END
WHERE estimasi_hari = 0 AND estimasi_jam = 0;
ALTER TABLE spj ADD CONSTRAINT spj_estimasi_hari_check CHECK (estimasi_hari >= 0);
ALTER TABLE spj ADD CONSTRAINT spj_estimasi_jam_check CHECK (estimasi_jam >= 0 AND estimasi_jam <= 23);
ALTER TABLE spj ADD CONSTRAINT spj_estimasi_durasi_check CHECK (NOT (estimasi_hari = 0 AND estimasi_jam = 0));

ALTER TABLE tugas_pengambilan ADD COLUMN IF NOT EXISTS estimasi_hari SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE tugas_pengambilan ADD COLUMN IF NOT EXISTS estimasi_jam SMALLINT NOT NULL DEFAULT 0;
UPDATE tugas_pengambilan SET estimasi_hari = 0, estimasi_jam = 1 WHERE estimasi_hari = 0 AND estimasi_jam = 0;
ALTER TABLE tugas_pengambilan ADD CONSTRAINT tp_estimasi_hari_check CHECK (estimasi_hari >= 0);
ALTER TABLE tugas_pengambilan ADD CONSTRAINT tp_estimasi_jam_check CHECK (estimasi_jam >= 0 AND estimasi_jam <= 23);
ALTER TABLE tugas_pengambilan ADD CONSTRAINT tp_estimasi_durasi_check CHECK (NOT (estimasi_hari = 0 AND estimasi_jam = 0));
COMMIT;
