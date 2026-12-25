import uuid
from html.parser import HTMLParser
class FilingText105(HTMLParser):
    def __init__(self):
        super().__init__();self.blocks=[];self.skip=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','ix:header','ix:hidden','head','noscript','svg') or (tag in ('div','span','section') and re.search('display:none|visibility:hidden',str(dict(attrs).get('style','')).replace(' ','').lower())):
            self.skip.append(tag)
        if tag in ('p','div','br','tr','li','h1','h2','h3'):self.blocks.append('\n')
    def handle_endtag(self,tag):
        if self.skip and self.skip[-1]==tag:self.skip.pop()
    def handle_data(self,data):
        if not self.skip:self.blocks.append(data)
def filingAnalysis105(blob):
    doc=FilingText105();doc.feed(blob.decode('utf-8',errors='replace'));doc.close()
    blocks=[' '.join(x.split()) for x in ''.join(doc.blocks).splitlines()]
    topics={'Earnings':r'\b(?:net income|earnings|revenue|gross margin|operating income|financial results)\b','Capital':r'\b(?:debt|liquidity|financing|credit agreement|notes due|repurchase|dividend)\b','Operations':r'\b(?:production|inventory|demand|supply|utilization|manufacturing)\b','Governance':r'\b(?:appointed|resigned|elected|board of directors|retire|employment agreement)\b','Regulation':r'\b(?:export|litigation|investigation|restriction|tariff)\b','Transactions':r'\b(?:acquisition|merger|disposition|purchase agreement)\b'}
    pick={};fallback=[]
    for part in blocks:
        if len(part)<75 or len(part.split())<10 or re.search('forward.looking|commission file|emerging growth|pursuant to the requirements|registrant.s telephone|table of contents|check mark',part,re.I):continue
        if len(fallback)<2:fallback.append(part[:440])
        for label,pattern in topics.items():
            hit=re.search(pattern,part,re.I)
            if hit and label not in pick:
                j=max(0,hit.start()-150)
                pick[label]=part[j:j+440]
    if not pick and not fallback:raise ValueError('No readable body')
    return dict(topics=list(pick),excerpts=list(dict.fromkeys(pick.values()))[:3] or fallback,
                eventScan11=True,event11=extract11(' '.join(blocks)))
def scan105(t,rows,old,contact):
    # Scan the first baseline document, then all new IDs still present in the feed.
    if not rows:return []
    saved={x['id']:x for x in old or []}
    targets=set()
    if not saved:targets.add(rows[0]['id'])
    else:targets={x['id'] for x in rows if x['id'] not in saved}
    scanned=0
    for i,r in enumerate(rows):
        past=saved.get(r['id'],{})
        if past.get('analysis'):
            r['analysis']=past['analysis']
            if past['analysis'].get('eventScan11') or not r.get('title','').startswith('8-K'):continue
        elif i and r['id'] not in targets and not past.get('scanError') and not r.get('title','').startswith('8-K'):continue
        if scanned>=4:continue
        scanned+=1
        doc=r.get('primary','')
        if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*\.html?',doc,re.I):
            r['scanError']='No supported primary HTML document';continue
        link=r['url'].rsplit('/',1)[0]+'/'+doc
        try:
            time.sleep(.25)
            raw=fetch9(link,contact)
            if len(raw)>=20000000:raise ValueError('Over document limit')
            r['analysis']=dict(url=link,**filingAnalysis105(raw))
        except urllib.error.HTTPError as err:r['scanError']='SEC returned HTTP '+str(err.code)+'. Review the filing index.'
        except ValueError as err:r['scanError']={'No readable body':'No readable paragraphs found in the primary document. Check the index and exhibits.','Over document limit':'Primary document reached the 20 MB limit.'}.get(str(err),'Unexpected SEC document address.')
        except Exception:r['scanError']='Could not download or parse this filing. Check the index.'
    return rows
def history105(body):
    t=body['ticker']
    if t not in CIK9:raise ValueError()
    key='research105:'+t
    with db9() as c:
        history=read9(c,key,[])
        if body.get('op')=='save':
            text=body['text']
            if not isinstance(text,str) or not 1<=len(text)<=40000:raise ValueError()
            entry=dict(key=uuid.uuid4().hex,time=now9().isoformat(timespec='seconds'),text=text,kind=str(body.get('kind','Research'))[:45])
            history=([entry]+history)[:40];put9(c,key,history)
        if body.get('op')=='detail':
            for item in history:
                if item['key']==body['key']:return item
            raise ValueError('Entry expired')
        return dict(items=[dict(key=x['key'],time=x['time'],kind=x['kind']) for x in history])
