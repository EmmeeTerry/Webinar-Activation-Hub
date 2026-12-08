# Campaign interface and performance contract

## Standing product principle
The Integrated Campaign Hub is the experience, not a directory of Bynder or other Hubs. Use plain campaign terminology in views, search, previews and PowerPoint. Represent the actual narrative, creative, activities, sequences, audiences and outcomes in place. Direct resource actions are acceptable where they open the actual asset, preview or activation tool; underlying system names, sync details, source lineage and implementation caveats belong in optional data details or maintenance documentation. No technical switches for missing classifications. The main fiscal selection governs dated activities; undated program design is clearly distinguished from delivery. Search matches are inventory/discovery, never measured marketing results.

## Current reporting situation
Paid media activity comes from the Paid Media Hub data feed. Historical figures come from its metrics.json, not a direct query of the detailed Looker report. The legacy summary does not guarantee exact use case, GEO, audience or period dimensions, so it is displayed separately as historical reporting and is not exported as scoped results. Do not label planned flights as completed delivery.
Detailed reporting URL: https://datastudio.google.com/u/0/reporting/185623c5-0f3a-4266-8503-47e2439b9d69/page/p_oogf9dmr7d?s=g3U8Jl7GQ3E
The benchmark values and their definitions have not been retrieved. Do not infer them.

## Performance feed v1
The UI and editable slides consume campaign-performance.json. Initial feed is empty intentionally. This public path is a schema and public-safe delivery option only. Do not populate with restricted metrics or confidential targets. For employee-only metrics replace the feed URL with an approved authenticated endpoint and verify access control outside SharePoint embedding.

Top-level: {schemaVersion:1, observations:[...]}.
Each observation: id (unique), activityType (paid_media|nurture|webinar), label, activityId (stable matching ID if available), campaign (dmr|adf|all), useCase (dpae|hcpo|crmr|dra|hpai|all), audience (ent|mid|all), geo (AMER|EMEA|APAC|all), periodStart and periodEnd (YYYY-MM-DD, requested fiscal scope), metric (label), unit (count|percent|USD or precise other unit), actual (number), benchmark (optional {value:number,unit:same unit,direction:higher|lower,label:applicable definition,source:approved source}). Optional numerator, denominator, asOf, sourceReport, currency, attribution and metric definition are retained for future extensions. Percent values use percentage points (0.82 means 0.82%). Match scope exactly: all means an explicitly computed aggregate, not missing data. Do not average rates or sum overlapping leads. For partial reporting periods use the requested quarter bounds with separate asOf/coverage fields; do not present unobserved future dates as actual.

The producer must calculate aggregate rows using authoritative measures for the desired dimensions. Use a stable activity ID for joins. Do not mix per-activity and aggregated observations in totals. Benchmarks are per metric and activity context, approved by reporting owner. No generic estimates. Only observations with matching scope and unique IDs show in the performance view and slides. Unavailable observations display as unavailable rather than zero. Tests use synthetic values in CI only.

## Validation
Run Campaign interface and performance validation. Use fixture rows for paid, nurture, webinar; reject cross-scope rows and duplicate identifiers. Assert higher/lower favorable direction, missing benchmark, actual metric rows in PowerPoint. Existing journey/search regressions remain separate.
