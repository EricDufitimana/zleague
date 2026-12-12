ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS statistics_not_recorded boolean NOT NULL DEFAULT false;
NOTIFY pgrst, 'reload schema';
