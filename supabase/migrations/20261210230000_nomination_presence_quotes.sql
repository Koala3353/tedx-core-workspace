-- Put the theme in quotes in the nomination question (request 948e5823).
update app_private.nomination_forms f
  set questions = (select jsonb_agg(case when q->>'key' = 'nominationReason'
      then jsonb_set(q, '{label}', to_jsonb('Why did you choose to nominate this person, and how do they embody the theme of "Presence"?'::text))
      else q end order by i) from jsonb_array_elements(f.questions) with ordinality as x(q, i))
  where exists(select 1 from jsonb_array_elements(f.questions) q where q->>'key' = 'nominationReason');
