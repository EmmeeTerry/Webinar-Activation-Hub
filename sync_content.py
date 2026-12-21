#!/usr/bin/env python3
"""
sync_content.py
----------------
Reads the full Content Mapping Master List sheet from Smartsheet and writes
content.json for the Content Library dashboard (content-hub.html). This is
a separate, independent pipeline from sync_webinars.py / webinars.json --
it does not touch or depend on the Webinar Activation Hub in any way.

Required environment variables:
    SMARTSHEET_API_TOKEN   Your Smartsheet API access token (same one used
                             for the webinar sync)
    CONTENT_SHEET_ID       Numeric ID of the Content Mapping Master List
                             (same one used for the webinar sync's related
                             resources -- reused here, not duplicated)

Run:
    python sync_content.py
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

try:
    import smartsheet
except ImportError:
    sys.exit("Missing dependency. Run: pip install smartsheet-python-sdk")

# ---------------------------------------------------------------------------
# CONFIG -- column-title mapping, confirmed against the real sheet already
# ---------------------------------------------------------------------------

COLUMN_MAP = {
    "title":       "Asset Title",             # plain text column
    "url":         "Asset Title (with Link)", # hyperlink cell -- we want the URL
    "type":        "Type",
    "campaign":    "Campaign",
    "useCase":     "Use Case",
    "funnelStage": "Funnel Stage",
    "ownerTeam":   "Owner Team",
    "audience":    "Audience",
    "status":      "Status",
    "region":      "Region",
    "publishDate": "Publish Date",
    "partnerUse":  "Partner Use (Y/N)",
    "paidMediaDate":      "Paid Media Date (If any)",
    "primaryActivation":  "Primary Activation Planned",  # existing Smartsheet source
    "marketingEmail":     "Marketing Email",
    "salesEmail":         "Sales Outreach Email",
    "sdrEmail":           "SDR Follow Up Email",
    "usedInCampaign":     "Used in Campaign",
    "promotionPeriod":    "Promotion Period",
    "ownerIndividual":    "Owner Individual",
    "publishedByVendor":  "Published By (Vendor)",
    "notes":              "Notes",
    "actionRequired":     "Action Required",
    "issueType":          "Issue Type",
    "abstract":           "Description",
    "partnerCampaignLink": "PMH Campaign Link",
    "fiscalYear":         "Fiscal Year",
    "fiscalQuarter":      "Fiscal Quarter",
    "outboundEmailEnterprise": "Outbound Email - Enterprise Audience",
    "outboundBannerEnterprise": "Outbound Email Banner Link - Enterprise Audience",
    "marketoPreviewEnterprise": "Marketo Outbound Image - Enterprise Audience",
    "paidSocialAds": "Paid Social Ads",
    "webinarImage": "Webinar Image",
    "approvedNewsImageUrl": "Approved News Image URL",
    "newsAnnouncement": "News Announcement",
    "newsPublishedUrl": "News Published URL",
    "newsPublishedDate": "News Published Date",
    "marketoOutboundImage": "Marketo Outbound Email Link - Enterprise Audience",
}

# Fields whose column is a hyperlink cell but where we want the visible text,
# not the link target (the URL is read separately via the "url" field above,
# from the same underlying column). marketingEmail/salesEmail are left OUT of
# this set on purpose -- we want their hyperlink URL, same as webinar links.
PROMOTION_DATE_COLUMNS = {
    "Content syndication": "Content Syndication Date (If any)",
    "SDR activation": "SDR Activation Date (If any)",
    "Email nurture": "Email Nurture Inclusion Date (If any)",
    "Bytesize promotion": "Bytesize Promotion Date (If any)",
    "Paid search (SEM)": "SEM Activation Date (If any)",
    "Field activation": "Field Activation Date (If any)",
    "Web / landing page": "Web page/Landing Page Date (If any)",
    "Organic social": "Organic Social Date (If any)",
}

TEXT_ONLY_FIELDS = {"title", "primaryActivation"}

OUTPUT_PATH = os.environ.get("OUTPUT_PATH", "content.json")
DEBUG_COLUMNS = os.environ.get("DEBUG_COLUMNS") == "1"

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def slugify(text):
    text = (text or "").lower().strip()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return re.sub(r"-+", "-", text).strip("-")[:90] or "untitled"


def truthy(value):
    if value is None:
        return False
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("true", "yes", "1", "checked")


def normalize_date(raw):
    if not raw:
        return None
    raw = str(raw)
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%Y-%m-%dT%H:%M:%S"):
        try:
            d = datetime.strptime(raw[:19] if fmt.endswith("S") else raw[:10], fmt)
            return d.strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def pretty_date(iso_date):
    if not iso_date:
        return ""
    try:
        return datetime.strptime(iso_date, "%Y-%m-%d").strftime("%b %d, %Y")
    except ValueError:
        return str(iso_date)


def looks_like_url(value):
    return isinstance(value, str) and value.strip().lower().startswith(("http://", "https://"))


def clean_url(value):
    return value if looks_like_url(value) else None


def marketo_email_preview(*values):
    for value in values:
        url = clean_url(value)
        if url and re.match(r"^https://[a-z0-9-]+\.marketodesigner\.com/", url, re.IGNORECASE):
            return url
    return None


def extract_value(cell, text_only=False):
    if cell is None:
        return None
    if not text_only and getattr(cell, "hyperlink", None) and getattr(cell.hyperlink, "url", None):
        return cell.hyperlink.url
    if cell.display_value is not None:
        return cell.display_value
    return cell.value


def activation_values(value):
    """Normalize Smartsheet multi-select arrays and legacy comma/semicolon text."""
    if isinstance(value, list):
        parts = value
    elif isinstance(value, dict):
        parts = value.get("values") or value.get("value") or []
        if not isinstance(parts, list):
            parts = [parts]
    else:
        parts = re.split(r"[,;\n]+", str(value or ""))
    return list(dict.fromkeys(str(part).strip() for part in parts if str(part).strip()))


ACTIVATION_LABELS = {
    "content syndication": "Content Syndication",
    "webinar syndication": "Webinar Syndication",
    "outbound email": "Outbound Email / Email Cadence",
    "marketing email": "Outbound Email / Email Cadence",
    "paid social": "Paid Media",
    "paid media": "Paid Media",
    "paid search": "Paid Search",
    "paid search (sem)": "Paid Search",
    "sem": "Paid Search",
    "organic social": "Organic Social",
    "sales email": "Sales Outreach",
    "sales outreach email": "Sales Outreach",
    "sales outreach": "Sales Outreach",
    "nurture email": "Nurture Email",
    "email nurture": "Nurture Email",
    "field activation": "Field Activation",
    "sdr activation": "Outbound Email / Email Cadence",
    "sdr email cadence": "Outbound Email / Email Cadence",
    "bytesize": "Bytesize",
    "bytesize promotion": "Bytesize",
    "campaign landing page": "Campaign Landing Page",
    "web / landing page": "Campaign Landing Page",
    "sales enablement": "Sales Enablement",
    "partner activation": "Partner Activation",
    "no planned promotion": "No Planned Promotion",
    "tbc": "TBC",
    "promoted fy25": "Promoted FY25",
    "email cadence": "Outbound Email / Email Cadence",
    "outbound email / email cadence": "Outbound Email / Email Cadence"
}

def normalize_activations(values):
    result = {}
    for value in values:
        value = str(value).strip()
        if not value:
            continue
        label = ACTIVATION_LABELS.get(value.lower(), value)
        result.setdefault(label.lower(), label)
    if len(result) > 1:
        result.pop("no planned promotion", None)
    return list(result.values())


def planned_activation_cell(row, col_id_by_title):
    """Read the structured MULTI_PICKLIST values, falling back to display text."""
    col_id = col_id_by_title.get("Primary Activation Planned")
    if col_id is None:
        return []
    cell = next((c for c in row.cells if c.column_id == col_id), None)
    if cell is None:
        return []
    object_value = getattr(cell, "object_value", None)
    if object_value is not None:
        values = getattr(object_value, "values", None)
        if values is None and isinstance(object_value, dict):
            values = object_value.get("values")
        if values is not None:
            return activation_values(values)
    return activation_values(extract_value(cell, text_only=True))


def cell_lookup_by_id(row, col_id_by_title, title, text_only=False):
    """Regular Sheets (unlike Reports) reliably match cell.column_id to
    column.id, so ID-based lookup works fine here."""
    col_id = col_id_by_title.get(title)
    if col_id is None:
        return None
    for cell in row.cells:
        if cell.column_id == col_id:
            return extract_value(cell, text_only)
    return None


# ---------------------------------------------------------------------------
# Fetch + transform
# ---------------------------------------------------------------------------

def fetch_content_rows(client, sheet_id):
    sheet = client.Sheets.get_sheet(sheet_id)
    col_id_by_title = {c.title: c.id for c in sheet.columns}

    if DEBUG_COLUMNS:
        print("\n--- Columns Smartsheet returned for Content Mapping Master List ---")
        for title in col_id_by_title:
            print(f"  '{title}'")
        missing = [v for v in COLUMN_MAP.values() if v not in col_id_by_title]
        if missing:
            print(f"  ! Not found (fix COLUMN_MAP): {missing}")

    if DEBUG_COLUMNS:
        print(f"\n--- Raw values for 'Promotion Period' / 'Used in Campaign' (first 8 rows) ---")
        for row in sheet.rows[:8]:
            pp = cell_lookup_by_id(row, col_id_by_title, "Promotion Period")
            uic = cell_lookup_by_id(row, col_id_by_title, "Used in Campaign")
            pp_col_id = col_id_by_title.get("Promotion Period")
            pp_cell = next((c for c in row.cells if c.column_id == pp_col_id), None)
            print(f"  row {row.row_number}: Promotion Period lookup={pp!r} "
                  f"(raw cell value={getattr(pp_cell,'value',None)!r}, display_value={getattr(pp_cell,'display_value',None)!r}, "
                  f"object_value={getattr(pp_cell,'object_value',None)!r})  "
                  f"Used in Campaign lookup={uic!r}")

    if "PMH Campaign Link" not in col_id_by_title and "Partner Campaign Link" not in col_id_by_title:
        print("WARNING: No PMH Campaign Link or Partner Campaign Link column found; partner emails cannot include campaign-specific CTAs.")
    items = []
    for row in sheet.rows:
        raw = {k: cell_lookup_by_id(row, col_id_by_title, v, text_only=k in TEXT_ONLY_FIELDS)
               for k, v in COLUMN_MAP.items()}
        # Older versions of the master sheet called this "Partner Campaign Link".
        # Use the PMH-specific column where present, with backward compatibility.
        if not raw.get("partnerCampaignLink"):
            raw["partnerCampaignLink"] = cell_lookup_by_id(
                row, col_id_by_title, "Partner Campaign Link")


        title = raw.get("title")
        if not title:
            # Fall back to the display text of the linked title column, in case
            # only that one was filled in for this row.
            title = cell_lookup_by_id(row, col_id_by_title, COLUMN_MAP["url"], text_only=True)
        if not title:
            continue  # skip only truly blank rows

        iso_date = normalize_date(raw.get("publishDate"))
        paid_media_iso = normalize_date(raw.get("paidMediaDate"))
        promotion_dates = []
        if paid_media_iso:
            promotion_dates.append({"channel": "Paid media", "date": pretty_date(paid_media_iso)})
        for channel, column in PROMOTION_DATE_COLUMNS.items():
            date = normalize_date(cell_lookup_by_id(row, col_id_by_title, column))
            if date:
                promotion_dates.append({"channel": channel, "date": pretty_date(date)})
        # One asset may be planned in many channels. A dated activation is a
        # documented plan, even if the legacy primary-channel cell omitted it.
        # Resource URL availability alone does not establish a plan.
        planned = planned_activation_cell(row, col_id_by_title)
        dated = [entry["channel"] for entry in promotion_dates]
        planned_activations = normalize_activations(planned + dated)
        items.append({
            "id": slugify(title) + "-" + str(row.row_number),
            "title": title,
            "url": clean_url(raw.get("url")),
            "type": raw.get("type") or "",
            "campaign": raw.get("campaign") or "",
            "useCase": raw.get("useCase") or "",
            "funnelStage": raw.get("funnelStage") or "",
            "ownerTeam": raw.get("ownerTeam") or "",
            "audience": raw.get("audience") or "",
            "status": raw.get("status") or "",
            "region": raw.get("region") or "",
            "publishDate": iso_date,
            "publishDateDisplay": pretty_date(iso_date),
            "partnerUse": truthy(raw.get("partnerUse")),
            "paidMediaDate": paid_media_iso,
            "paidMediaDateDisplay": pretty_date(paid_media_iso) if paid_media_iso else "",
            "primaryActivation": raw.get("primaryActivation") or "",
            "plannedActivations": planned_activations,
            "marketingEmail": clean_url(raw.get("marketingEmail")),
            "outboundEmailEnterprise": clean_url(raw.get("outboundEmailEnterprise")),
            "outboundBannerEnterprise": clean_url(raw.get("outboundBannerEnterprise")),
            "marketoPreviewEnterprise": marketo_email_preview(
                raw.get("marketoOutboundImage"), raw.get("marketoPreviewEnterprise")
            ),
            "paidSocialAds": clean_url(raw.get("paidSocialAds")),
            "salesEmail": clean_url(raw.get("salesEmail")),
            "sdrEmail": clean_url(raw.get("sdrEmail")),
            "usedInCampaign": "Yes" if truthy(raw.get("usedInCampaign")) else "No",
            "promotionDates": promotion_dates,
            "promotionPeriod": raw.get("promotionPeriod") or "",
            "ownerIndividual": raw.get("ownerIndividual") or "",
            "publishedByVendor": raw.get("publishedByVendor") or "",
            "notes": raw.get("notes") or "",
            "actionRequired": raw.get("actionRequired") or "",
            "abstract": raw.get("abstract") or "",
            "webinarImage": clean_url(raw.get("webinarImage")),
            "approvedNewsImageUrl": clean_url(raw.get("approvedNewsImageUrl")),
            "newsAnnouncement": raw.get("newsAnnouncement") or "Not Requested",
            "newsPublishedUrl": clean_url(raw.get("newsPublishedUrl")),
            "newsPublishedDate": normalize_date(raw.get("newsPublishedDate")),
            "marketoOutboundImage": clean_url(raw.get("marketoOutboundImage")),
            "partnerCampaignLink": clean_url(raw.get("partnerCampaignLink")),
            "fiscalYear": raw.get("fiscalYear") or "",
            "fiscalQuarter": raw.get("fiscalQuarter") or "",
            "issueType": raw.get("issueType") or "",
        })
    return items


def main():
    token = os.environ.get("SMARTSHEET_API_TOKEN")
    content_sheet_id = os.environ.get("CONTENT_SHEET_ID")

    missing = [n for n, v in [
        ("SMARTSHEET_API_TOKEN", token),
        ("CONTENT_SHEET_ID", content_sheet_id),
    ] if not v]
    if missing:
        sys.exit(f"Missing required environment variables: {', '.join(missing)}")

    client = smartsheet.Smartsheet(token)
    client.errors_as_exceptions(True)

    print("Fetching Content Mapping Master List...")
    items = fetch_content_rows(client, content_sheet_id)
    print(f"  {len(items)} content items fetched.")

    output = {
        "lastRefreshed": datetime.now(timezone.utc).isoformat(),
        "items": items,
    }

    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2)
    print(f"Wrote {OUTPUT_PATH} with {len(items)} content items.")


if __name__ == "__main__":
    main()
