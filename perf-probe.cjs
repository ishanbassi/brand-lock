const { spawn } = require('child_process');
const WebSocket = require('ws');
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=9229', '--user-data-dir=E:\\my-code\\trademarx\\tmp\\perf-probe', 'about:blank'], {stdio:'ignore'});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let targets; for(let i=0;i<50;i++){try {targets=await (await fetch('http://127.0.0.1:9229/json')).json();break;}catch{await sleep(200)}}
  const ws = new WebSocket(targets[0].webSocketDebuggerUrl); await new Promise(r=>ws.once('open',r));
  let id=0; const pending=new Map(), errors=[]; ws.on('message',raw=>{const m=JSON.parse(raw); if(m.id && pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)} else if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));});
  const send=(method,params={})=>new Promise(r=>{const n=++id;pending.set(n,r);ws.send(JSON.stringify({id:n,method,params}))});
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__long=[]; new PerformanceObserver(l=>window.__long.push(...l.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true});`});
  await send('Page.navigate',{url:'https://trademarx.in/'}); await sleep(20000);
  const result=await send('Runtime.evaluate',{returnByValue:true,expression:`JSON.stringify({nav:performance.getEntriesByType('navigation').map(n=>({responseStart:n.responseStart,domContentLoaded:n.domContentLoadedEventEnd,load:n.loadEventEnd})),paint:performance.getEntriesByType('paint'),long:window.__long, resources:performance.getEntriesByType('resource').sort((a,b)=>b.duration-a.duration).slice(0,15).map(x=>({name:x.name,duration:Math.round(x.duration),start:Math.round(x.startTime),bytes:x.transferSize})), angular:!!document.querySelector('[ng-version]')})`});
  console.log(result.result.result.value); console.log('errors',JSON.stringify(errors));
  console.log('interaction', (await send('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const i=document.querySelector('app-live-search input'); const b=document.querySelector('app-live-search button'); if(!i)return 'missing'; i.value='testbrand'; i.dispatchEvent(new Event('input',{bubbles:true})); return JSON.stringify({disabled:b.disabled, input:i.outerHTML, root:document.querySelector('app-root').outerHTML.slice(0,500)})})()`})).result.result.value); ws.close(); chrome.kill();
})().catch(e=>{console.error(e);chrome.kill();process.exitCode=1});
