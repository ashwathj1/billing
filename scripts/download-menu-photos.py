"""Download explicitly selected Commons photographs and retain attribution. Requires beautifulsoup4/Pillow."""
import sys,json,re,urllib.request,urllib.parse,hashlib,io,concurrent.futures
from pathlib import Path
from bs4 import BeautifulSoup
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
UA={'User-Agent':'MenuPhotoReview/1.0'}
def get(url):
 return urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=25).read()
def fetch(pair):
 name,title=pair
 source='https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(title.replace(' ','_'))
 try:
  soup=BeautifulSoup(get(source),'html.parser')
  license=None
  for table in soup.select('.licensetpl'):
   short=table.select_one('.licensetpl_short');link=table.select_one('.licensetpl_link')
   if short and link and (short.text.strip().startswith(('CC BY','CC0')) or short.text.strip()=='Public domain'):
    license=(short.text.strip(),link.text.strip());break
  if not license:raise ValueError('No supported reuse licence')
  author=soup.select_one('#fileinfotpl_aut')
  author=author.find_next_sibling('td').get_text(' ',strip=True) if author else ''
  desc=soup.select_one('#fileinfotpl_desc')
  desc=desc.find_next_sibling('td').get_text(' ',strip=True) if desc else ''
  if re.search('AI-generated|AI generated|artificial intelligence|Midjourney',desc,re.I):raise ValueError('Generated image')
  if not author:raise ValueError('No attribution')
  urls=[a['href'] for a in soup.select('.fullImageLink .mw-thumbnail-link') if re.search(r'/(?:250|330|500)px-',a['href'])]
  preview=soup.select_one('.fullImageLink img');original=soup.select_one('.fullImageLink a')
  urls += [preview['src'],original['href']] if preview and original else []
  last='No image'
  for url in urls:
   try:
    raw=get(url);im=Image.open(io.BytesIO(raw));im.verify()
    if im.format not in ['JPEG','PNG','WEBP']:continue
    ext={'JPEG':'jpg','PNG':'png','WEBP':'webp'}[im.format]
    file=re.sub('[^a-z0-9]+','-',name.lower()).strip('-')+'.'+ext
    (ROOT/'public/menu'/file).write_bytes(raw)
    return name,{'file':file,'title':title,'source':source,'author':author,'license':license[0],'licenseUrl':license[1],'description':desc,'downloadUrl':url,'sha256':hashlib.sha256(raw).hexdigest(),'changes':'Unmodified Wikimedia preview; displayed cropped to fit menu cards.'}
   except Exception as e:last=str(e)
  raise ValueError(last)
 except Exception as e:return name,{'error':str(e),'source':source}
if __name__=='__main__':
 selection=json.loads((ROOT/'assets/menu/selection.json').read_text(encoding='utf-8'))
 path=ROOT/'assets/menu/downloaded.json';out=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
 work=[(n,t) for n,t in selection.items() if not out.get(n,{}).get('file') or out[n].get('title')!=t]
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
  for n,v in pool.map(fetch,work):
   out[n]=v;path.write_text(json.dumps(out,indent=2,ensure_ascii=False),encoding='utf-8');print(n,v.get('file',v.get('error')),flush=True)
