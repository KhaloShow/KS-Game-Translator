"""Public-key-only index generator. Never reads a private key or publishes packages."""
import base64, hashlib, io, json, re, stat, zipfile, unicodedata, urllib.request, urllib.parse
from html.parser import HTMLParser
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
MAX_PACKAGE=90*1024*1024
MAX_INDEX=2*1024*1024
ROOT='https://raw.githubusercontent.com/KhaloShow/KS-Game-Translator/main/packages/'
ART='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'
ADAPTERS={'238320':'outlast-ue3-v1','414700':'outlast2-ue3-v1'}
FILE_PREFIXES={'238320':'KSOutlast','414700':'KSOutlast2'}
VARIANTS={'ar-IQ','ar-SA','ar-EG','ar-AE','ar-KW','ar-JO','ar-QA','ar-MA','ar-LB','ar-SY','ar-OM','ar-BH','ar-DZ','ar-TN','ar-PS','ar-YE','ar-LY','ar-SD','ar-MR'}
def fail(x): raise ValueError(x)
def safe_id(x):return isinstance(x,str) and re.fullmatch(r'[1-9][0-9]{0,9}',x) and int(x)<=4294967295
VERSION_RE=re.compile(r'^(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){1,3}(b|-beta(\.(0|[1-9][0-9]{0,5}))?|-rc(\.(0|[1-9][0-9]{0,5}))?)?$')
def version_key(v):
    if not isinstance(v,str) or len(v)>32 or not VERSION_RE.fullmatch(v):fail('invalid version')
    stage=2;pre=0;core=v
    if core.endswith('b'):stage=0;core=core[:-1]
    elif '-' in core:
        core,suffix=core.split('-',1);parts=suffix.split('.')
        stage=0 if parts[0]=='beta' else 1
        if len(parts)==2:pre=int(parts[1])
    n=tuple(map(int,core.split('.')))
    return n+(0,)*(4-len(n))+(stage,pre)
def canonical_filename(r):
    prefix=FILE_PREFIXES.get(r['id'])
    if not prefix:fail('unapproved adapter filename')
    variant=r.get('variant','')
    return prefix+('-'+variant if variant else '')+'-v'+r['version']+'.kspack'
def validate_record(r):
    legacy={'schema','id','name','version','size','sha256','url','status','image','adapter'}
    activated=legacy|{'activation','file'}
    if set(r) not in (legacy,activated,activated|{'variant'}) or type(r['schema']) is not int or r['schema']!=1 or not safe_id(r['id']):fail('invalid record fields')
    if not isinstance(r['name'],str) or not r['name'].strip() or len(r['name'])>160 or any(ord(c)<32 or 127<=ord(c)<=159 or c in '\u200b\u200c\u200d\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069' for c in r['name']):fail('invalid name')
    version_key(r['version'])
    if type(r['size']) is not int or not 0<r['size']<=MAX_PACKAGE or not isinstance(r['sha256'],str) or not re.fullmatch('[a-f0-9]{64}',r['sha256']):fail('invalid payload metadata')
    if ADAPTERS.get(r['id'])!=r['adapter']:fail('unapproved adapter')
    if r['id']=='414700' and r['name']!='Outlast 2':fail('invalid official game title')
    if 'variant' in r and r['variant'] not in VARIANTS:fail('invalid localization variant')
    if r['image'] not in ('',ART+r['id']+'/library_600x900.jpg'):fail('untrusted artwork URL')
    if set(r)==legacy:
        if r['status']!='published' or r['url']!=ROOT+r['id']+'.kspack':fail('not a published legacy record')
    else:
        # This signature only binds the package, not a rights assertion.
        # Index inclusion is possible solely after exact owner-controlled repo upload.
        if r['status']!='ready-for-owner-upload' or r['activation']!='trusted-owner-upload' or r['url']!='' or r['file']!=canonical_filename(r):fail('invalid owner activation record')
def verify_record(env,pub):
    if set(env)!={'payload','signature'}:fail('invalid signed envelope')
    raw=base64.b64decode(env['payload'],validate=True);sig=base64.b64decode(env['signature'],validate=True)
    Ed25519PublicKey.from_public_bytes(pub).verify(sig,raw)
    r=json.loads(raw);validate_record(r);return r
def safe_zip(z,max_count,max_size):
    seen=set();total=0
    for i in z.infolist():
        if i.filename in seen or i.is_dir() or '\\' in i.filename or any(x in ('','.','..') for x in i.filename.split('/')) or stat.S_ISLNK(i.external_attr>>16) or i.flag_bits&1:fail('unsafe zip entry')
        seen.add(i.filename);total+=i.file_size
    if len(seen)>max_count or total>max_size:fail('archive limit exceeded')
    return seen
def validate_inner(data,record):
    if len(data)!=record['size'] or hashlib.sha256(data).hexdigest()!=record['sha256']:fail('payload hash/size mismatch')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        files=safe_zip(z,17,128*1024*1024)
        if record['adapter']=='outlast-ue3-v1':
            required={'patch/manifest.json','patch/OLGame/CookedPCConsole/Startup.upk','patch/OLGame/Localization/INT/OLGame.int'}
            regional={'OLGame/Localization/POL/olgame.POL','OLGame/Localization/POL/olnarrative.POL','OLGame/Localization/POL/OLNarrativeDLC.POL','OLGame/Localization/POL/olsubtitles.POL','OLGame/Localization/POL/OLSubtitlesDLC.POL','Engine/Localization/POL/Launch.pol','Engine/Localization/POL/OnlineSubsystemGameSpy.pol','Engine/Localization/POL/Startup.pol','Engine/Localization/POL/WinDrv.pol','Engine/Localization/POL/XWindow.pol','Engine/Localization/POL/subtitles.POL','OLGame/Localization/INT/OLGame.int','OLGame/CookedPCConsole/Startup.upk'}
            if len(files)==17:
                if not required.issubset(files) or any(x not in required and not x.startswith(('patch/OLGame/Localization/POL/','patch/Engine/Localization/POL/')) for x in files):fail('unexpected legacy patch file')
            elif record.get('variant') and files=={'patch/manifest.json'}|{'patch/'+p for p in regional}:
                if z.getinfo('patch/manifest.json').file_size>65536:fail('manifest too large')
                m=json.loads(z.read('patch/manifest.json'))
                if m.get('app_id')!='238320' or m.get('game')!='Outlast' or m.get('locale')!='POL' or m.get('status')!='localization' or not isinstance(m.get('files'),list) or len(m['files'])!=len(regional):fail('invalid regional Outlast manifest')
                targets=set()
                for f in m['files']:
                    if not isinstance(f,dict) or f.get('target') not in regional or f.get('source')!=f.get('target') or f['target'] in targets or not re.fullmatch('[a-f0-9]{64}',f.get('sha256','')) or not re.fullmatch('[a-f0-9]{64}',f.get('patch_sha256','')) or f['sha256']==f['patch_sha256']:fail('invalid regional Outlast target')
                    targets.add(f['target'])
                    if hashlib.sha256(z.read('patch/'+f['target'])).hexdigest()!=f['patch_sha256']:fail('regional Outlast patch digest mismatch')
                if targets!=regional:fail('missing regional Outlast target')
            else:fail('unsupported regional package')
        elif record['adapter']=='outlast2-ue3-v1':
            required={'OLGame/Localization/INT/OLGame.int','OLGame/Localization/INT/OLSubtitles.int','OLGame/Localization/INT/OLNarrative.int','OLGame/CookedPCConsole/Startup.upk'}
            allowed=required|{'OLGame/Localization/INT/GFxUI.int'}
            if not 5<=len(files)<=6 or not {'patch/'+p for p in required}.issubset(files) or any(x!='patch/manifest.json' and x not in {'patch/'+p for p in allowed} for x in files):fail('unexpected Outlast 2 patch files')
            if z.getinfo('patch/manifest.json').file_size>65536:fail('manifest too large')
            m=json.loads(z.read('patch/manifest.json'))
            if m.get('app_id')!='414700' or m.get('game')!='Outlast 2' or m.get('locale') not in ('ar',record.get('variant','')) or not isinstance(m.get('files'),list) or len(m['files'])+1!=len(files):fail('invalid Outlast 2 manifest')
            targets=set()
            for f in m['files']:
                if not isinstance(f,dict) or f.get('target') not in allowed or f.get('source')!=f.get('target') or f['target'] in targets or not re.fullmatch('[a-f0-9]{64}',f.get('sha256','')) or not re.fullmatch('[a-f0-9]{64}',f.get('patch_sha256','')):fail('invalid Outlast 2 manifest file')
                targets.add(f['target'])
                if hashlib.sha256(z.read('patch/'+f['target'])).hexdigest()!=f['patch_sha256']:fail('Outlast 2 patch digest mismatch')
            if not required.issubset(targets):fail('missing Outlast 2 target')
        else:fail('unsupported package')
        # Read all entries, checking CRC before index accepts the upload.
        if z.testzip() is not None:fail('corrupt patch archive')
def inspect_container(path,pub):
    if path.is_symlink() or path.stat().st_size>MAX_PACKAGE:fail('invalid container path/size')
    with zipfile.ZipFile(path) as z:
        if safe_zip(z,2,MAX_PACKAGE)!= {'record.json','payload.kspack'}:fail('unexpected container entries')
        if z.getinfo('record.json').file_size>65536:fail('record too large')
        env=json.loads(z.read('record.json'));r=verify_record(env,pub)
        if path.name!=(r.get('file') or r['id']+'.kspack'):fail('filename/game mismatch')
        validate_inner(z.read('payload.kspack'),r)
    return env
def normalized_name(name):
    return " ".join(unicodedata.normalize('NFC',name).split()).casefold()
def valid_marker_name(name):
    if not isinstance(name,str) or not name.strip() or len(name)>160:return False
    if any(unicodedata.category(c) in ('Cc','Cf') for c in name):return False
    if '://' in name or '/' in name or '\\' in name or re.search(r'(?i)\b(www\.|https?:|ftp:)',name):return False
    return True
def parse_marker(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size>512:fail('invalid development marker')
    if not valid_marker_name(path.stem):fail('invalid marker filename')
    lines=path.read_text(encoding='utf-8-sig').strip().splitlines()
    if len(lines)>2:fail('invalid marker lines')
    name=lines[0].strip() if lines else path.stem
    if not valid_marker_name(name):fail('invalid marker name')
    appid=''
    if len(lines)==2:
        match=re.fullmatch(r'(?:Steam ID:\s*)?([1-9][0-9]{0,9})',lines[1].strip(),flags=re.I)
        if not match or not safe_id(match[1]):fail('invalid Steam ID')
        appid=match[1]
    return {'name':name,'id':appid,'image':''}
# Known official title explicitly checked against Steam's current store page.
VERIFIED_TITLES={'238320':'Outlast'}
class _SteamTitle(HTMLParser):
    def __init__(self):super().__init__();self.title=''
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='meta' and a.get('property')=='og:title':self.title=a.get('content','')
class _SteamSearch(HTMLParser):
    def __init__(self):super().__init__();self.rows=[];self.appid=None;self.title=None;self.in_title=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='a' and 'search_result_row' in a.get('class','').split():
            appid=a.get('data-ds-appid','')
            link=urllib.parse.urlparse(a.get('href',''))
            self.appid=appid if safe_id(appid) and link.scheme=='https' and link.hostname=='store.steampowered.com' and link.path.startswith('/app/'+appid+'/') else None
            self.title=[];self.in_title=False
        elif self.appid and tag=='span' and 'title' in a.get('class','').split():
            self.in_title=True
    def handle_data(self,data):
        if self.appid and self.in_title:self.title.append(data)
    def handle_endtag(self,tag):
        if tag=='span' and self.in_title:self.in_title=False
        if tag=='a' and self.appid:
            self.rows.append((self.appid,''.join(self.title)))
            self.appid=None;self.title=None;self.in_title=False
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a,**kw):return None
def steam_html(url,expected_path):
    op=urllib.request.build_opener(_NoRedirect())
    req=urllib.request.Request(url,headers={'User-Agent':'KS public catalog verifier/1.0'})
    with op.open(req,timeout=6) as response:
        end=urllib.parse.urlparse(response.geturl())
        if end.scheme!='https' or end.hostname!='store.steampowered.com' or not end.path.startswith(expected_path):fail('unexpected Steam response')
        raw=response.read(1024*1024+1)
        if len(raw)>1024*1024:fail('Steam response too large')
    return raw.decode('utf-8',errors='replace')
def resolve_steam(marker):
    name=normalized_name(marker['name']);appid=marker['id']
    try:
        if appid:
            if not safe_id(appid):return ('','')
            if normalized_name(VERIFIED_TITLES.get(appid,''))==name:return (appid,ART+appid+'/library_600x900.jpg')
            parser=_SteamTitle()
            parser.feed(steam_html('https://store.steampowered.com/app/'+appid+'/?l=english','/app/'+appid+'/'))
            title=parser.title[:-9] if parser.title.endswith(' on Steam') else parser.title
            if normalized_name(title)==name:return(appid,ART+appid+'/library_600x900.jpg')
            return ('','')
        # Official Steam Store search, games only. Never use fuzzy matches,
        # arbitrary URLs, non-numeric IDs or ambiguous exact result names.
        query=urllib.parse.urlencode({'term':marker['name'],'category1':'998','l':'english'})
        parser=_SteamSearch();parser.feed(steam_html('https://store.steampowered.com/search/?'+query,'/search/'))
        exact={i for i,title in parser.rows if normalized_name(title)==name}
        if len(exact)!=1:return ('','')
        appid=next(iter(exact))
        return(appid,ART+appid+'/library_600x900.jpg')
    except Exception:
        # Offline fallback only for an already explicitly verified official title.
        known={i for i,title in VERIFIED_TITLES.items() if normalized_name(title)==name and (not appid or appid==i)}
        if len(known)==1:
            i=next(iter(known));return(i,ART+i+'/library_600x900.jpg')
        return ('','')
def matches_marker(marker,records):
    name=normalized_name(marker['name'])
    options=[r for r in records if normalized_name(r['name'])==name and (not marker['id'] or r['id']==marker['id'])]
    return len({r['id'] for r in options})==1
def generate(folder,pub,developing=None,artwork_resolver=resolve_steam):
    paths=sorted(folder.glob('*.kspack'))
    if len(paths)>500:fail('too many games')
    records=[inspect_container(p,pub) for p in paths]
    verified=[verify_record(e,pub) for e in records]
    keys=[(r['id'],r.get('variant',''),version_key(r['version'])) for r in verified]
    if len(keys)!=len(set(keys)):fail('duplicate game/locale/version')
    names={}
    for r in verified:
        if names.setdefault(r['id'], normalized_name(r['name']))!=normalized_name(r['name']):fail('game variants must have identical official names')
    markers=[];remove=[];seen=set();lookups=0
    if developing is not None:
        markerpaths=sorted(developing.glob('*.txt'))
        if len(markerpaths)>500:fail('too many developing games')
        for path in markerpaths:
            try:m=parse_marker(path)
            except (ValueError,UnicodeError,OSError) as e:
                print('Skipped invalid development marker:',path.name, str(e));continue
            if matches_marker(m,verified):remove.append(path);continue
            key=(normalized_name(m['name']),m['id'])
            if key in seen:continue
            seen.add(key)
            # Bounded network use: only explicit IDs, max 25 official title checks.
            if lookups<25:
                lookups+=1
                resolved,candidate=artwork_resolver(m)
                if safe_id(resolved) and (not m['id'] or m['id']==resolved) and candidate==ART+resolved+'/library_600x900.jpg':
                    m['id']=resolved;m['image']=candidate
            markers.append(m)
    data=json.dumps({'schema':1,'records':records,'developing':markers},ensure_ascii=True,separators=(',',':')).encode()+b'\n'
    if len(data)>MAX_INDEX:fail('index too large')
    tmp=folder/'index.json.tmp';tmp.write_bytes(data);tmp.replace(folder/'index.json')
    # Exact matched marker paths are derived locally from the fixed folder;
    # never touch an unmatched name, any package, README, or other file.
    for path in remove:path.unlink()
if __name__=='__main__':
    repo=Path(__file__).resolve().parents[2]
    generate(repo/'packages',Path(__file__).with_name('catalog.pub').read_bytes(),repo/'developing')
