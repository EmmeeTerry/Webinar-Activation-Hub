# Customer touchpoint maps and messaging sequences

This is an extension to living-playbook.html, not a new Hub. Search records are the shared derived index. The new journey does not modify content.json, webinars.json, paid-media.json, source rows, synchronization workflows, or the existing story/quarter/teams/materials/paid/slides tabs.

## Data lineage and update behavior

| View | Source | Refresh |
|---|---|---|
| First and next touch map | Content Mapping Master, Webinar Calendar Report, Paid Media Hub, published email catalogs; existing search index | Rebuilt on page load from existing published feeds |
| Ad, content, webinar and linked email previews | Existing source URLs, cover manifest and paid media creative | As existing sources update |
| Global sequence references | Authorized Bynder extraction; campaign-sequence-references.json | Snapshot of documented card order; rebuild with build_sequence_references.py after approved source revision. Not a live Marketo integration. |
| Alignment | Explicit use-case classifications, existing strategy and buying-group feed | Existing feed refresh |
| Slides | Same scoped view model | Rebuilt when selections change |

The sequence reference file contains only customer-facing subjects, banner references, sanitized customer destination paths, authenticated preview links and documented order. It excludes raw email body text, recipient identifiers, private account targeting, credentials, and draft Americas automation rules. Source owners should approve publication scope. Do not place raw Bynder exports in the public repo. A future approved authenticated endpoint can replace the snapshot without a new UI or manual inventory. To regenerate after authorization: python build_sequence_references.py /secure/path/to/authorized-extraction.json. Review changed records and validate before publishing.

## Relationship and filtering semantics

A direct relationship uses a source record link, matching asset ID, or exact normalized customer destination/CTA. It is evidence of a designed/available activation relationship, not actual person-level exposure. A shared classification is not a direct relationship. Undated documented email sequences are not proof of delivery in the selected quarter or region. Global or unclassified resources are marked as such; explicit use-case filter excludes unclassified examples. Period mode prioritizes dated activity by default; strict period option keeps undated resources but does not claim they ran. Alignment counts are source-record coverage, not impressions, delivery or pipeline.

The regional October 2026 nurture deck informs the view design only. Do not apply its scoring, routing, suppression or timing rules globally. MOPs must validate live workflow logic. Do not infer missing audience variants.

## Testing

Run the Campaign customer journey validation GitHub Actions workflow. Chromium uses existing repository feeds and the actual paid media primary feed when accessible. The test verifies all five use cases, 15 tracks/73 steps, filters, sequence comparisons, shared URLs, alignment drilldown, search, fallback and PowerPoint model. Test artifacts contain screenshots. External image access is separately sampled; source access and PPTX cross-origin conversion may vary. Never claim SharePoint or GitHub Pages deployment has been verified from CI alone.
