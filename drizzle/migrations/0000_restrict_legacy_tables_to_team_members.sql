CREATE OR REPLACE FUNCTION public.is_team_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT _user_id IS NOT NULL
    AND _user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.user_profiles p
      JOIN auth.users u ON u.id = p.user_id
      WHERE p.user_id = _user_id
        AND p.role IS NOT NULL
        AND u.email_confirmed_at IS NOT NULL
        AND lower(u.email) LIKE '%@penaquadros.com'
    )
$$;

REVOKE ALL ON FUNCTION public.is_team_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_member(uuid) TO authenticated, service_role;

ALTER POLICY "Authenticated insert lead_history" ON public.lead_history WITH CHECK (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated read lead_history" ON public.lead_history USING (public.is_team_member(auth.uid()));

ALTER POLICY "authenticated_read_all_profiles" ON public.user_profiles USING (
  auth.uid() = user_id
  OR public.is_team_member(auth.uid())
  OR (user_id IS NULL AND lower(trim(email)) = lower(trim(coalesce(auth.jwt() ->> 'email', ''))))
);

ALTER POLICY "Authenticated read pipeline_cards" ON public.pipeline_cards USING (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated update pipeline_cards" ON public.pipeline_cards USING (public.is_team_member(auth.uid())) WITH CHECK (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated insert pipeline_cards" ON public.pipeline_cards WITH CHECK (public.is_team_member(auth.uid()));

ALTER POLICY "Anyone can manage card labels" ON public.pipeline_card_labels USING (public.is_team_member(auth.uid())) WITH CHECK (public.is_team_member(auth.uid()));
ALTER POLICY "Anyone can read card labels" ON public.pipeline_card_labels USING (public.is_team_member(auth.uid()));

ALTER POLICY "Authenticated update pipeline_tasks" ON public.pipeline_tasks USING (public.is_team_member(auth.uid())) WITH CHECK (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated insert pipeline_tasks" ON public.pipeline_tasks WITH CHECK (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated read pipeline_tasks" ON public.pipeline_tasks USING (public.is_team_member(auth.uid()));

ALTER POLICY "Anyone can read anotacoes" ON public.lead_anotacoes USING (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated users can create anotacoes" ON public.lead_anotacoes WITH CHECK (public.is_team_member(auth.uid()));

ALTER POLICY "Authenticated users can create anexos" ON public.lead_anexos WITH CHECK (public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated users can read anexos" ON public.lead_anexos USING (public.is_team_member(auth.uid()));

ALTER POLICY "Authenticated users can read lead anexos" ON storage.objects USING (bucket_id = 'lead-anexos' AND public.is_team_member(auth.uid()));
ALTER POLICY "Authenticated read contracts" ON storage.objects USING (bucket_id = 'contracts' AND public.is_team_member(auth.uid()));