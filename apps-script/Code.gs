/**
 * Network Quest sync. Paste this whole file into Extensions > Apps Script of your Google Sheet.
 * 1) Change YOUR_SECRET_KEY below (or keep the generated one). Never share it or post it online.
 * 2) Deploy > New deployment > type: Web app > Execute as: Me > Who has access: Anyone > Deploy.
 * 3) Copy the Web app URL. Paste URL + key into the Network Quest page once.
 */
const KEY = 'YOUR_SECRET_KEY';
const PHOTO_FOLDER = 'Network Quest Photos';

function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet(){ return out_({ok:true,app:'Network Quest sync'}); }

function sheet_(name, header){
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if(!sh){ sh = ss.insertSheet(name); sh.appendRow(header); sh.setFrozenRows(1); sh.getRange(1,1,1,header.length).setFontWeight('bold'); }
  return sh;
}
const H = {
  People:['id','name','group','region','town','SO rating','stage','updated','json'],
  Events:['id','date','activity','points','people','json'],
  Meta:['key','json'],
  Policies:['person','insurer','product','type','capital guarantee','purchased','maturity','sum assured','premium','notes']
};
function idMap_(sh){
  const n = sh.getLastRow(); const m = {};
  if(n>1){ sh.getRange(2,1,n-1,1).getValues().forEach((r,i)=>{ m[r[0]] = i+2; }); }
  return m;
}
function upsert_(sh, rows){ // rows: arrays with id in col 0
  const m = idMap_(sh); const add = [];
  rows.forEach(r=>{ if(m[r[0]]) sh.getRange(m[r[0]],1,1,r.length).setValues([r]); else add.push(r); });
  if(add.length) sh.getRange(sh.getLastRow()+1,1,add.length,add[0].length).setValues(add);
}
function del_(sh, ids){
  const m = idMap_(sh); ids.map(id=>m[id]).filter(Boolean).sort((a,b)=>b-a).forEach(r=>sh.deleteRow(r));
}
function rewritePolicies_(people){
  const sh = sheet_('Policies', H.Policies); const n = sh.getLastRow();
  const names = {}; people.forEach(p=>names[p.name] = 1);
  if(n>1){ const v = sh.getRange(2,1,n-1,1).getValues(); for(let i=v.length-1;i>=0;i--){ if(names[v[i][0]]) sh.deleteRow(i+2); } }
  const rows = [];
  people.forEach(p=>(p.policies||[]).forEach(x=>rows.push([p.name,x.insurer||'',x.product||'',x.type||'',({full:'Capital guaranteed',partial:'Partly guaranteed',none:'Not guaranteed'})[x.cg]||'',x.bought||'',x.maturity||'',x.sa||'',x.prem||'',x.notes||''])));
  if(rows.length) sh.getRange(sh.getLastRow()+1,1,rows.length,10).setValues(rows);
}
function trim_(s){ s = String(s==null?'':s); return s.length>49000 ? s.slice(0,49000) : s; }

function doPost(e){
  let req; try{ req = JSON.parse(e.postData.contents); }catch(err){ return out_({ok:false,error:'bad request'}); }
  if(!req || req.key !== KEY) return out_({ok:false,error:'auth'});
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try{
    const a = req.action;
    if(a==='ping') return out_({ok:true});
    if(a==='load'){
      const P = sheet_('People',H.People), E = sheet_('Events',H.Events), M = sheet_('Meta',H.Meta);
      const col = (sh,c)=>{ const n=sh.getLastRow(); return n>1 ? sh.getRange(2,c,n-1,1).getValues().map(r=>r[0]) : []; };
      const parse = s=>{ try{ return JSON.parse(s); }catch(err){ return null; } };
      const meta = {}; const mk = col(M,1), mv = col(M,2); mk.forEach((k,i)=>{ meta[k] = parse(mv[i]); });
      return out_({ok:true, people:col(P,9).map(parse).filter(Boolean), events:col(E,6).map(parse).filter(Boolean), meta:meta});
    }
    if(a==='save'){
      if(req.people && req.people.length){
        upsert_(sheet_('People',H.People), req.people.map(p=>[p.id,p.name||'',p.group||'',p.region||'',p.town||'',p.so||0,p.stage||'',new Date(),trim_(JSON.stringify(p))]));
        rewritePolicies_(req.people);
      }
      if(req.events && req.events.length) upsert_(sheet_('Events',H.Events), req.events.map(v=>[v.id,v.d||'',v.act||'',v.pts||0,(v.per||[]).map(x=>x.pid).join(' '),trim_(JSON.stringify(v))]));
      if(req.delPeople && req.delPeople.length) del_(sheet_('People',H.People), req.delPeople);
      if(req.delEvents && req.delEvents.length) del_(sheet_('Events',H.Events), req.delEvents);
      if(req.meta){ const M = sheet_('Meta',H.Meta); Object.keys(req.meta).forEach(k=>upsert_(M,[[k,trim_(JSON.stringify(req.meta[k]))]])); }
      return out_({ok:true});
    }
    if(a==='photoPut'){
      const it = DriveApp.getFoldersByName(PHOTO_FOLDER); const folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
      const blob = Utilities.newBlob(Utilities.base64Decode(req.data), req.mime||'image/webp', 'nq-'+Date.now()+(req.mime==='image/jpeg'?'.jpg':'.webp'));
      const f = folder.createFile(blob);
      return out_({ok:true,id:f.getId()});
    }
    if(a==='photoGet'){
      const res = {};
      (req.ids||[]).slice(0,15).forEach(id=>{ try{ const b = DriveApp.getFileById(id).getBlob(); res[id] = 'data:'+b.getContentType()+';base64,'+Utilities.base64Encode(b.getBytes()); }catch(err){} });
      return out_({ok:true,photos:res});
    }
    return out_({ok:false,error:'unknown action'});
  } catch(err){ return out_({ok:false,error:String(err)}); }
  finally{ lock.releaseLock(); }
}
