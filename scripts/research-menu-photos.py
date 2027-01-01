import concurrent.futures,html,json,re,time,urllib.request,urllib.parse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'assets/menu/candidates.json'
names=re.findall(r'^    "([^"]+)": \d', (ROOT/'src/main/services/vegetarian.ts').read_text(),re.M)
alias={'Idli (2)':'Idli','Mini Idli (14)':'Mini idli','Poori Masala (2)':'Poori masala','Gulab Jamun (2)':'Gulab jamun','Chapati Kurma (2)':'Chapati kurma','Parotta Kurma (2)':'Parotta kurma','Medu Vadai':'Medu vada','Ven Pongal':'Ven pongal','Masala Vadai':'Masala vada','Sambar Vadai':'Sambar vada','Curd Vadai':'Dahi vada','Plain Uthappam':'Uttapam','Onion Uthappam':'Onion uttapam','Tomato Uthappam':'Tomato uttapam','Mixed Veg Uthappam':'Vegetable uttapam','Paal Payasam':'Rice kheer','Semiya Payasam':'Seviyan kheer','Mosambi Juice':'Mosambi juice','Extra Chapati':'Chapati','Extra Rice':'Cooked rice','Packaged Water (1 L)':'Bottled water'}
from bs4 import BeautifulSoup
UA={'User-Agent':'MenuPhotoReview/1.0'}
def page(url):
 return BeautifulSoup(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=20).read(),'html.parser')
def fetch(name):
 query=alias.get(name,name)
 category=query[:1].upper()+query[1:].lower()
 try:
  soup=page('https://commons.wikimedia.org/wiki/Category:'+urllib.parse.quote(category.replace(' ','_')))
  files=[a.get('title') for a in soup.select('.gallerytext a') if (a.get('title') or '').startswith('File:')]
  return name,list(dict.fromkeys(files))
 except Exception:return name,[]
if __name__=='__main__':
 cache={}
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
  for name,result in pool.map(fetch,names):
   cache[name]=result
   (ROOT/'assets/menu/categories.json').write_text(json.dumps(cache,indent=2,ensure_ascii=False),encoding='utf-8')
   print(name,len(result),flush=True)
