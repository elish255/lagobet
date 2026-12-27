update public.lagobet_events event
set odds_markets = coalesce((
  select jsonb_agg(market.value order by market.ordinality)
  from jsonb_array_elements(case when jsonb_typeof(event.odds_markets) = 'array' then event.odds_markets else '[]'::jsonb end) with ordinality as market(value, ordinality)
  where case
    when (market.value ->> 'odds') ~ '^[0-9]+(\.[0-9]+)?$' then (market.value ->> 'odds')::numeric <= 250
    else false
  end
), '[]'::jsonb)
where jsonb_typeof(event.odds_markets) = 'array'
  and exists (
    select 1
    from jsonb_array_elements(event.odds_markets) as market(value)
    where case
      when (market.value ->> 'odds') ~ '^[0-9]+(\.[0-9]+)?$' then (market.value ->> 'odds')::numeric > 250
      else false
    end
  );
