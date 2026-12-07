#!/usr/bin/env python3
"""Read paid media sheet and publish a limited campaign activity feed.
No raw sheet dumps, requestor information, budget, TAL, notes or internal creative URLs.
"""
import json, os, re, urllib.request, urllib.parse, datetime, pathlib

TOKEN=os.environ["SMARTSHEET_API_TOKEN"]
SHEET=os.environ["PAID_MEDIA_SHEET_ID"]
ROOT="https://api.smartsheet.com/2.0/sheets/"
CAMPAIGNS={"ai data foundation":"AI Data Foundation","data modernization & resilience":"Data Modernization & Resilience","data modernization and resilience":"Data Modernization & Resilience"}
CASES=["Data Readiness and Activation for AI","High Performance AI-Ready Infrastructure","Cyber Risk Mitigation & Recovery","Data Platform Architectures & Economics","Hybrid Cloud Platform & Operations"]
CHANNELS={"Paid Social Media (LinkedIn)":"Paid Media","Content Syndication":"Content Syndication","Webinar Syndication":"Webinar Syndication","Programmatic Display":"Programmatic Display","3rd-Party Tech Media":"3rd-Party Tech Media"}
PUBLIC_HOSTS={"www.hitachivantara.com","hitachivantara.com","www.linkedin.com","linkedin.com","www.brighttalk.com","brighttalk.com","www.youtube.com","youtube.com","youtu.be"}
IMAGE_HOSTS={"www.hitachivantara.com","hitachivantara.com","hitachi-vantara.github.io"}

def get(page):
    req=urllib.request.Request(ROOT+SHEET+"?pageSize=100&page="+str(page),headers={"Authorization":"Bearer "+TOKEN,"Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=60) as r:
        return json.load(r)

def clean(v):
    return str(v if v is not None else "").strip()

def url(v,hosts):
    try:
        p=urllib.parse.urlsplit(clean(v))
        if p.scheme=="https" and p.hostname in hosts and not p.username and not p.password:
            # Strip query/fragment to avoid exporting tracking identifiers or access tokens.
            return urllib.parse.urlunsplit((p.scheme,p.netloc,p.path,"",""))
    except ValueError:
        pass
    return ""

def date(v):
    s=clean(v)
    return s if re.fullmatch(r"\d{4}-\d{2}-\d{2}",s) else ""

def slug(v):
    s=clean(v)
    return s if re.fullmatch(r"[A-Za-z0-9_.-]{1,100}",s) else ""

def taxonomy(v, choices):
    s=clean(v).lower()
    return ", ".join(x for x in choices if x.lower() in s)

def main():
    first=get(1)
    columns={c["id"]:c["title"] for c in first["columns"]}
    required={"Content Name","Campaign","Asset ID","Tactic ID","Status","Channel"}
    if not required.issubset(columns.values()):
        raise SystemExit("Required media columns missing")
    allrows=list(first.get("rows",[]))
    total=first.get("totalRowCount",first.get("totalRows"))
    if not isinstance(total,int):
        total=None
    ids={r["id"] for r in allrows}
    if len(ids)!=len(allrows):
        raise SystemExit("Duplicate rows on first page")
    page=1
    batch=allrows[:]
    while (len(allrows)<total if total is not None else len(batch)==100):
        page+=1
        if page>1000:
            raise SystemExit("Pagination safety limit exceeded")
        batch=get(page).get("rows",[])
        if not batch:
            break
        newids={r["id"] for r in batch}
        if len(newids)!=len(batch) or newids.intersection(ids):
            raise SystemExit("Repeated page or duplicate rows; existing feed preserved")
        ids.update(newids)
        allrows.extend(batch)
    if total is not None and len(allrows)!=total:
        raise SystemExit("Incomplete source pagination; existing feed preserved")
    total=len(allrows)
    print("Source pagination completed:",total,"rows across",page,"pages")
    output=[]
    seen=set()
    skipped={"unmapped":0,"no_public_asset":0,"not_live":0,"duplicate":0}
    for row in allrows:
        cells={columns.get(c["columnId"],""):c for c in row.get("cells",[])}
        def v(k):
            c=cells.get(k,{})
            return c.get("displayValue",c.get("value",""))
        def u(k,hosts):
            c=cells.get(k,{})
            return url((c.get("hyperlink") or {}).get("url") or v(k),hosts)
        aid=slug(v("Asset ID"))
        tid=slug(v("Tactic ID"))
        camp=taxonomy(v("Campaign"),list(CAMPAIGNS.values()))
        if not camp or not aid or not tid:
            skipped["unmapped"]+=1
            continue
        status=clean(v("Status"))
        # Public preview deliberately limited to explicitly live/completed activity
        # with a public-facing destination. Planned/internal records stay at source.
        if status.lower() not in {"live","active","completed","complete","launched","in market","in-market","ended"}:
            skipped["not_live"]+=1
            continue
        dest=u("Destination URL",PUBLIC_HOSTS) or u("Ungated URL",PUBLIC_HOSTS)
        if not dest:
            skipped["no_public_asset"]+=1
            continue
        # Use the public landing URL's path as a fallback label rather than raw notes.
        title=clean(v("Content Name"))[:250]
        if not title or "@" in title:
            title=aid.replace("-"," ")
        channels=[name for k,name in CHANNELS.items() if v(k) is True or clean(v(k)).lower() in {"true","1","yes"}]
        raw=clean(v("Channel")).lower()
        for term,label in [("linkedin","Paid Media"),("paid social","Paid Media"),("paid search","Paid Search"),("syndication","Content Syndication"),("webinar syndication","Webinar Syndication"),("programmatic","Programmatic Display"),("tech media","3rd-Party Tech Media")]:
            if term in raw and label not in channels: channels.append(label)
        if not channels: channels=["Paid Media"]
        case=taxonomy(", ".join(clean(v(k)) for k in ("Use Case / Sub-campaign","DMR Use Case","AI Use Case","Unique Use Case")),CASES)
        audience=taxonomy(v("Audience Segment"),["Enterprise","Midmarket"])
        region=taxonomy(v("Region"),["Global","AMER","EMEA","APAC"])
        stage=taxonomy(v("Funnel Stage"),["TOFU","MOFU","BOFU","Hero"])
        key=(aid,tid,region,tuple(channels))
        if key in seen:
            skipped["duplicate"]+=1
            continue
        seen.add(key)
        output.append({"id":"media-"+str(row["id"]),"assetId":aid,"tacticId":tid,"title":title,"campaign":camp,"useCase":case,"audience":audience,"region":region,"funnelStage":stage,"status":status,"date":date(v("Launch Date")),"endDate":date(v("End Date")),"period":taxonomy(v("Fiscal Half"),["1H","2H","H1","H2"]),"channels":channels,"image":u("Creative Preview IMG",IMAGE_HOSTS) or u("Tile IMG",IMAGE_HOSTS) or u("Snapshot IMG",IMAGE_HOSTS),"url":dest,"liveAd":u("LinkedIn Ad - LIVE",PUBLIC_HOSTS),"hubUrl":"https://hitachi-vantara.github.io/paid-media-hub/?asset="+urllib.parse.quote(aid,safe="")})
    print("Source rows:",total,"Eligible media activities:",len(output),"Excluded counts:",json.dumps(skipped))
    if not output:
        raise SystemExit("No eligible rows; inspect source status/ID mapping before publishing")
    payload={"lastRefreshed":datetime.datetime.now(datetime.timezone.utc).isoformat(),"scope":"Public-facing live/completed activities only; no budgets, targeting lists or performance data.","items":output}
    tmp=pathlib.Path("paid-media.json.tmp")
    tmp.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    tmp.replace("paid-media.json")

if __name__=="__main__":
    try: main()
    except Exception:
        raise SystemExit("Paid media sync failed: "+type(__import__("sys").exc_info()[1]).__name__+". No new feed published.")
