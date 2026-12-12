ALTER TABLE public.matches DROP COLUMN IF EXISTS statistics_not_recorded;
NOTIFY pgrst, 'reload schema';
