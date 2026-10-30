CREATE TABLE public.prediction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  input_date date NOT NULL,
  input_hour smallint NOT NULL,
  inputs jsonb NOT NULL,
  prediction double precision,
  model_name text,
  model_version text,
  mode text NOT NULL,
  status text NOT NULL,
  error_message text,
  inference_ms double precision
);
GRANT ALL ON public.prediction_history TO service_role;
ALTER TABLE public.prediction_history ENABLE ROW LEVEL SECURITY;
CREATE INDEX prediction_history_created_idx ON public.prediction_history (created_at DESC);