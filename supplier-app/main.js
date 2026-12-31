import { CapacitorBarcodeScanner } from '@capacitor/barcode-scanner'
const error=document.querySelector('#error')
function connect(value) {
  const url=new URL(value)
  if(url.protocol!=='http:' || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) || url.port!=='47820' || url.pathname!=='/waiter' || !/^#[a-f0-9]{64}$/.test(url.hash)) throw Error('Scan the supplier pairing QR shown by this shop.')
  location.assign(url.href)
}
document.querySelector('#pair').onsubmit=e=>{e.preventDefault();try{connect(document.querySelector('#url').value)}catch(e){error.textContent=e.message}}
document.querySelector('#scan').onclick=async()=>{try{const result=await CapacitorBarcodeScanner.scanBarcode({hint:0});connect(result.ScanResult)}catch(e){error.textContent=e.message}}
document.body.style.cssText='font:20px system-ui;padding:30px;background:#fff8ef;color:#222'
for(const element of document.querySelectorAll('button,input'))element.style.cssText='font:inherit;padding:16px;margin:12px 0;max-width:100%'
