#!/usr/bin/env python3
"""Derive a customer-facing sequence reference index from an authorized Bynder export.
Do not commit the input export, full email bodies, internal rules, or tokens.
Run only when the source owner has approved the metadata for this delivery surface.
"""
import argparse, json, re
from pathlib import Path
from urllib.parse import urlsplit

USE_CASES = {
    "Data Platform, Architecture & Economics":"dpae",
    "Hybrid Cloud Platform & Operations":"hcpo",
    "Cyber Risk Mitigation & Recovery":"crmr",
    "Data Readiness and Activation for AI":"dra",
    "High Performance AI-ready Infrastructure":"hpai",
}
HOSTS={"www.hitachivantara.com","www.brighttalk.com","portal.gigaom.com","go.hitachivantara.com"}
MARKETO=re.compile(r"https://sj17\.marketodesigner\.com/m\?explictHostname=app-sj17\.marketo\.com#EME\d+&isPreview$")
ADOBE=re.compile(r"https://experience\.adobe\.com/#/@hitachi/so:611-JBK-771/marketo-engage/email/\d+(?:/overview/details)?$")
BYNDER=re.compile(r"https://brand\.hitachivantara\.com/guidelines/guide/[a-f0-9-]+/page/[a-f0-9-]+$")
def public_dest(url):
    if not isinstance(url,str): return ""
    p=urlsplit(url)
    # Only the source's already identified customer-facing host and path. Tracking and
    # recipient/session params are not included. Review any future functional query ID.
    return f"https://{p.hostname}{p.path}" if p.scheme=="https" and p.hostname in HOSTS and p.path and p.path!="/" else ""
def banner(email):
    for i in email.get("images",[]):
        u=i.get("url","")
        if not u.startswith("https://go.hitachivantara.com/rs/611-JBK-771/images/"):continue
        f=u.split("/")[-1]
        if re.search(r"logo|facebook|twitter|linkedin|youtube|instagram|footer|social|spacer",f,re.I):continue
        if re.search(r"header|banner|email|em\d|em%20\d",f,re.I):return u.split("?")[0]
    return ""
def preview(u):
    return u if isinstance(u,str) and (MARKETO.fullmatch(u) or ADOBE.fullmatch(u)) else ""
def build(source):
    emails={e["resource_id"]:e for e in source["emails"]}
    tracks=[]
    for i,t in enumerate(source["email_sequences"],1):
        assert BYNDER.fullmatch(t["source_url"]), "Unexpected Bynder link"
        aud=t["audience_heading"]
        auds=["ent","mid"] if re.search(r"enterprise.*mid",aud,re.I) else ["mid"] if re.search(r"mid.market",aud,re.I) else ["ent"] if re.search("enterprise",aud,re.I) else []
        uc=USE_CASES[t["use_case"]] if t.get("use_case") else ""
        steps=[]
        for row in t["steps"]:
            e=emails[row["email_resource_id"]]
            ctas=[]
            for c in e.get("ctas",[]):
                label=c.get("label","")
                url=public_dest(c.get("destination_url"))
                if not label or not url or re.search(r"^hitachi vantara$|^(yes|no)$|unsubscribe|privacy|preferences|facebook|linkedin|youtube|twitter|^EM\d",label,re.I) or re.search(r"/confirmation-|/$",url):continue
                ctas.append({"label":label,"url":url})
            steps.append({"position":row["position"],"subject":e["subject"],"preview":preview(e.get("original_preview_url")),"banner":banner(e),"cta":ctas[:3]})
        assert [x["position"] for x in steps]==list(range(1,len(steps)+1)), "Nonconsecutive source positions"
        tracks.append({"id":"track-"+str(i),"camp":"adf" if t["campaign"].startswith("AI") else "dmr","uc":uc,"kind":"Outbound" if t["page_title"]=="Outbound Emails" else "General nurture" if t["page_title"]=="Nurture Email Program" else "Use-case nurture","aud":auds,"source":t["source_url"],"steps":steps})
    return {"version":1,"source":"Bynder campaign playbook extraction; customer-facing subject, banner references, sanitized destinations, authenticated source links only. Documented order, not verified live send rules. No internal email body, audience targeting values, tracking tokens or regional draft rules.","tracks":tracks}
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("authorized_export",type=Path);p.add_argument("--output",type=Path,default=Path("campaign-sequence-references.json"));a=p.parse_args()
    data=build(json.loads(a.authorized_export.read_text(encoding="utf-8")))
    a.output.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"{len(data['tracks'])} documented tracks, {sum(len(t['steps']) for t in data['tracks'])} email references")
