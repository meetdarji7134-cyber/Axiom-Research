from decimal import Decimal
from difflib import SequenceMatcher

def quantities(value):
    """Canonicalize signs, decimal precision and units. Never equate % with points."""
    v=value.lower().replace('−','-').replace('–','-')
    v=re.sub(r'\$([+-])(?=\d)',r'\1$',v)
    v=re.sub(r'(?<=\d),(?=\d{3}\b)','',v)
    v=re.sub(r'\b(?:fiscal(?: year)?|fy)\s*(?=20\d\d\b)','',v)
    v=re.sub(r'\b(?:million|billion|thousand|percentage points?|percent|basis points?)\b',
             lambda m:{'million':'m','billion':'b','thousand':'k','percent':'%'}.get(m[0],'bps' if m[0].startswith('basis') else 'pp'),v)
    result=set()
    pat=r'\b[a-z]+[a-z0-9]*\d[a-z0-9]*\b|\d{4}-\d\d-\d\d|(?P<sign>[+-]?)(?P<usd>\$?)(?P<num>\d+(?:\.\d+)?)(?:\s*(?P<unit>%|(?:pp|bps|[mbkx])\b))?'
    for match in re.finditer(pat,v):
        if not match['num']:
            result.add(match[0]);continue
        n=Decimal(match['num']);scale=match['unit'] or ''
        left=v[max(0,match.start()-48):match.start()]
        down=re.search(r'\b(?:fell|down|declined?|dropped?|decreased?|decrease|slid|shrank|contracted|declining|falling|lower)\s*(?:(?:by|of)\s*)?$',left)
        right=v[match.end():match.end()+22]
        if match['sign']=='-' or (scale in ('%','pp','bps') and not match['sign'] and (down or re.match(r'\s+(?:decline|drop|decrease|fall)\b',right))):n=-n
        if scale=='bps':n/=100;scale='pp'
        if scale in ('k','m','b'):
            n*=dict(k=1000,m=1000000,b=1000000000)[scale]
            scale='' if match['usd'] else ' scaled'
        result.add(match['usd']+format(n.normalize(),'f')+scale)
    return result

def quality105(text,ids,evidence,prior,role):
    cited=' '.join(evidence[k] for k in ids).lower()
    s=text.lower()
    for phrase in [r'\b(?:new record|highest ever|lowest ever|record.setting)\b',r'\brecord (?:high|low|sales|revenue|profit|earnings|growth|level)',r'\ball.time (?:high|low)',r'\b(?:unprecedented|guaranteed|risk.free|bankrupt|insolvent|record.breaking)\b',r'\b(?:raised|lowered|cut|reaffirmed) (?:its )?guidance\b']:
        hit=re.search(phrase,s)
        if hit and hit[0] not in cited:raise ValueError('Unsupported record, certainty or guidance claim')
    if role in TEAM10:
        if 'K' in evidence and 'structured acquisition facts · completed' in evidence['K'].lower() and re.search(r'\b(?:acquisition|deal|transaction)\b.{0,100}\b(?:invalidated|cancelled|canceled|undone|not close|fail to close|fall through)\b',s):
            raise ValueError('Completed acquisition cannot be reversed by a contingent payment condition')
        if 'J' in evidence and re.search(r'\b(?:exceed(?:s|ed)?|breach(?:es|ed)?|violate[sd]?|below|insufficient)\b.{0,35}\bcash (?:buffer|floor|reserve)\b|\bcash (?:buffer|floor|reserve)\b.{0,35}\b(?:breached|exceeded|violated|insufficient)\b',s):
            raise ValueError('Use the calculated cash floor and headroom in J; do not infer a breach')
        if re.search(r'\b(?:threshold|loss limit|risk limit|loss cap|stop.loss|breach(?:es|ed)?)\b',s) and 'J' in evidence:
            raise ValueError('The stress scenario defines no loss threshold')
        if re.search(r'\b(?:above|below|exceeding|under) (?:its |the )?(?:historical|historic|long.term) (?:levels?|norms?|average|trend|range)',s) and 'historical average' not in cited:
            raise ValueError('Historical comparison lacks a cited baseline')
        if role=='guard' and re.search(r'\b(?:reshoring|export|revenue|operating margin|tariffs?)\b',s):
            raise ValueError('Review cash, reservations and stress exposure using G, H or J')
        if 'A' in ids and 'annual change' in evidence['A'].lower():
            negative=bool(re.search(r'annual change\s*[-−]',evidence['A'].lower()))
            opposite=r'increased|rose|grew|surged|expanded|climbed' if negative else r'fell|declined|dropped|shrank|contracted'
            if re.search(r'\b(?:annual |yearly )?(?:sales|revenue)\s+(?:has |had )?(?:'+opposite+r')\b',s):
                raise ValueError('Revenue direction conflicts with annual evidence')
        if re.search(r'\b(?:order (?:was |has been )?(?:filled|approved|executed)|trade (?:was )?approved|buy now|sell now)\b',s):
            raise ValueError('Model cannot authorize or claim a fill')
        if role=='events' and re.search(r'\b(?:caused|drove|proves|confirmed|resulted in|led to)\b',s):
            raise ValueError('Headlines cannot establish causality')
        required={'business':'AB','events':'CDIK','signal':'EF','guard':'GHJ','manager':'H','panel':'ABCDEFGHIJK'}
        if role=='events' and 'K' in evidence and evidence['K'].startswith('Structured acquisition facts') and not set(ids).intersection('IK'):
            raise ValueError('Cite the selected acquisition in I or K')
        if role in required and not set(ids).intersection(required[role]):
            raise ValueError('Cite the assigned evidence '+required[role])
    def norm(x):return re.findall(r'[a-z]{4,}',x.casefold())
    words=norm(s)
    for old in prior.values():
        other=norm(old.get('text',''))
        if len(words)>=7 and len(other)>=7:
            if SequenceMatcher(None,words,other).ratio()>=.85 or len(set(words)&set(other))/max(1,len(set(words)|set(other)))>=.77:
                raise ValueError('Repeated earlier argument')

# Avoid free-form quantitative assertions, including spelled-out and Unicode digits.
import unicodedata
NUMWORDS12 = re.compile(r"\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|trillion|half|quarter|third|double|triple|twice|percent|percentage|basis points?|bps|first|second|fourth|fifth|dozen)\b", re.I)
def qualitative12(s):
    if any(ch.isnumeric() for ch in s):return False
    s=unicodedata.normalize('NFKC',s)
    return not any(ch.isnumeric() or ch in '$%€£¥' for ch in s) and not NUMWORDS12.search(s)
