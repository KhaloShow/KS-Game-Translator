"""Public-key-only index generator. Never reads a private key or publishes packages."""
import base64, hashlib, io, json, re, stat, zipfile
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
MAX_PACKAGE=90*1024*1024
MAX_INDEX=2*1024*1024
ROOT='https://raw.githubusercontent.com/KhaloShow/KS-Game-Translator/main/packages/'
ART='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'
ADAPTERS={'238320':'outlast-ue3-v1'}
FILE_PREFIXES={'238320':'KSOutlast'}
def fail(x): raise ValueError(x)
def safe_id(x):return isinstance(x,str) and re.fullmatch(r'[1-9][0-9]{0,9}',x) and int(x)<=4294967295
def canonical_filename(r):
    prefix=FILE_PREFIXES.get(r['id'])
    if not prefix:fail('unapproved adapter filename')
    return prefix+'-v'+r['version']+'.kspack'
def validate_record(r):
    legacy={'schema','id','name','version','size','sha256','url','status','image','adapter'}
    activated=legacy|{'activation','file'}
    if set(r) not in (legacy,activated) or type(r['schema']) is not int or r['schema']!=1 or not safe_id(r['id']):fail('invalid record fields')
    if not isinstance(r['name'],str) or not r['name'].strip() or len(r['name'])>160 or any(ord(c)<32 or 127<=ord(c)<=159 or c in '\u200b\u200c\u200d\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069' for c in r['name']):fail('invalid name')
    if not isinstance(r['version'],str) or not re.fullmatch(r'[0-9][A-Za-z0-9._-]{0,31}',r['version']) or '..' in r['version']:fail('invalid version')
    if type(r['size']) is not int or not 0<r['size']<=MAX_PACKAGE or not isinstance(r['sha256'],str) or not re.fullmatch('[a-f0-9]{64}',r['sha256']):fail('invalid payload metadata')
    if ADAPTERS.get(r['id'])!=r['adapter']:fail('unapproved adapter')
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
        if record['adapter']!='outlast-ue3-v1' or len(files)!=17:fail('unsupported package')
        required={'patch/manifest.json','patch/OLGame/CookedPCConsole/Startup.upk','patch/OLGame/Localization/INT/OLGame.int'}
        if not required.issubset(files) or any(x not in required and not x.startswith(('patch/OLGame/Localization/POL/','patch/Engine/Localization/POL/')) for x in files):fail('unexpected patch file')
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
def generate(folder,pub):
    paths=sorted(folder.glob('*.kspack'))
    if len(paths)>500:fail('too many games')
    records=[inspect_container(p,pub) for p in paths]
    ids=[verify_record(e,pub)['id'] for e in records]
    if len(ids)!=len(set(ids)):fail('multiple files for same game ID; keep one approved package per game')
    data=json.dumps({'schema':1,'records':records},ensure_ascii=True,separators=(',',':')).encode()+b'\n'
    if len(data)>MAX_INDEX:fail('index too large')
    tmp=folder/'index.json.tmp';tmp.write_bytes(data);tmp.replace(folder/'index.json')
if __name__=='__main__':
    repo=Path(__file__).resolve().parents[2]
    generate(repo/'packages',Path(__file__).with_name('catalog.pub').read_bytes())
