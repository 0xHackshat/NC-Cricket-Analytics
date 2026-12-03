/** Boundary Sheets bridge. Configure SPREADSHEET_ID and IMPORT_TOKEN in Script Properties. */
const SCHEMA = {
  Matches: ['match_id','date','type','tournament','ground','city','team','opponent','team_score','opponent_score','winner','result','outcome','payload_json'],
  Players: ['player_id','name'],
  Teams: ['team_id','name'],
  Batting: ['match_id','inning','team','player_id','name','runs','balls','fours','sixes','dismissal'],
  Bowling: ['match_id','inning','team','player_id','name','balls','maidens','runs','wickets','wides','no_balls'],
  Fielding: ['match_id','inning','team','player_id','name','catches','run_outs','stumpings']
};
const TARGET_TEAM_ID = '3058764';
const TARGET_TEAM_NAME = 'Naupada Challengers';

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'ping';
    if (action === 'ping') return output({ok:true,service:'Boundary Sheets bridge'});
    if (action === 'publicData') {
      const book=openDatabase();
      const sheet=book.getSheetByName('Matches');
      if(!sheet)throw new Error('Matches sheet has not been initialized by the administrator.');
      const rows=sheet.getDataRange().getValues();
      const matches=rows.slice(1).filter(r=>r[0]&&r[13]).map(r=>{try{return JSON.parse(String(r[13]));}catch(_){return null;}}).filter(m=>m&&String(m.teamId)===TARGET_TEAM_ID);
      return output({ok:true,matches});
    }
    if (action === 'fetchCricHeroes') {
      authorize((e.parameter && e.parameter.token) || '');
      return fetchCricHeroes((e.parameter && e.parameter.matchId) || '');
    }
    if (action !== 'data') return output({ok:false,error:'Unknown action'});
    authorize((e.parameter && e.parameter.token) || '');
    const book = openDatabase();
    ensureSchema(book);
    rebuildTargetTables(book);
    const sheet = book.getSheetByName('Matches');
    const rows = sheet.getDataRange().getValues();
    const matches = rows.slice(1).filter(r=>r[0] && r[13]).map(r=>JSON.parse(String(r[13])));
    return output({ok:true,matches});
  } catch (err) { return output({ok:false,error:String(err.message || err)}); }
}

function fetchCricHeroes(matchId) {
  if (!/^\d+$/.test(String(matchId))) throw new Error('Match ID must contain digits only.');
  const apiKey=PropertiesService.getScriptProperties().getProperty('CRIC_HEROES_API_KEY');
  if (!apiKey) throw new Error('Set CRIC_HEROES_API_KEY in Apps Script Script Properties. The key in the supplied sample request was rejected by CricHeroes.');
  const url='https://api.cricheroes.in/api/v1/scorecard/v2/get-scorecard/'+encodeURIComponent(matchId);
  const response=UrlFetchApp.fetch(url,{
    method:'get',
    muteHttpExceptions:true,
    followRedirects:true,
    headers:{
      'api-key':apiKey,
      'udid':Utilities.getUuid(),
      'device-type':'3',
      'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15',
      'Referer':'https://webticker.cricheroes.com/',
      'Origin':'https://webticker.cricheroes.com',
      'Accept':'application/json'
    }
  });
  const status=response.getResponseCode(), body=response.getContentText();
  if(status<200 || status>=300) throw new Error('CricHeroes returned HTTP '+status+'.');
  let data;
  try { data=JSON.parse(body); } catch (_) { throw new Error('CricHeroes returned a response that was not valid JSON.'); }
  if(data && data.status===false) {
    const reason=data.message || data.msg || data.error || data.reason || data;
    let detail;
    try { detail=typeof reason==='string' ? reason : JSON.stringify(reason); }
    catch (_) { detail=String(reason); }
    if(detail.length>900) detail=detail.slice(0,900)+'…';
    return output({ok:false,error:'CricHeroes rejected the scorecard request: '+detail});
  }
  return output({ok:true,data:data});
}

// Run once from the Apps Script editor as the deploying account to grant the
// external-request scope before using the CricHeroes proxy from the app.
function authorizeExternalFetch() {
  const response=UrlFetchApp.fetch('https://api.cricheroes.in/',{muteHttpExceptions:true});
  Logger.log('External request permission granted; HTTP '+response.getResponseCode());
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    authorize(body.token || '');
    if (body.action !== 'upsertMatch' || !body.match) throw new Error('Expected an upsertMatch request.');
    const m = body.match;
    if (!m.id || !m.team || !m.opponent || !Array.isArray(m.innings)) throw new Error('The match record is incomplete.');
    if (String(m.teamId) !== TARGET_TEAM_ID) throw new Error('Import blocked: only '+TARGET_TEAM_NAME+' (CricHeroes team ID '+TARGET_TEAM_ID+') can be imported.');
    ensureSchema(openDatabase());
    upsertMatch(m);
    return output({ok:true,match_id:String(m.id)});
  } catch (err) { return output({ok:false,error:String(err.message || err)}); }
  finally { try { lock.releaseLock(); } catch (_) {} }
}

function openDatabase() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Set SPREADSHEET_ID in Apps Script Project Settings → Script Properties.');
  return SpreadsheetApp.openById(id);
}
function authorize(token) {
  const expected = PropertiesService.getScriptProperties().getProperty('IMPORT_TOKEN');
  if (!expected || !token || token !== expected) throw new Error('Invalid import token.');
}
function ensureSchema(book) {
  Object.keys(SCHEMA).forEach(name=>{
    let sheet = book.getSheetByName(name);
    if (!sheet) sheet = book.insertSheet(name);
    const headers = SCHEMA[name];
    if (sheet.getLastRow() === 0) sheet.getRange(1,1,1,headers.length).setValues([headers]);
    else {
      const existing = sheet.getRange(1,1,1,Math.max(sheet.getLastColumn(),headers.length)).getValues()[0];
      if (existing.slice(0,headers.length).join('|') !== headers.join('|')) throw new Error('Unexpected headers in the '+name+' sheet. Keep the supplied header row.');
    }
  });
}
function upsertMatch(m) {
  const book=openDatabase(), id=String(m.id), sheet=book.getSheetByName('Matches');
  const rows=sheet.getDataRange().getValues().slice(1).filter(row=>String(row[0])!==id);
  rows.push([id,m.date||'',m.type||'',m.tournament||'',m.ground||'',m.city||'',TARGET_TEAM_NAME,m.opponent||'',m.teamSummary||'',m.opponentSummary||'',m.winner||'',m.result||'',m.outcome||'',JSON.stringify(m)]);
  writeTable(sheet,'Matches',rows);
  rebuildTargetTables(book);
}
function rebuildTargetTables(book) {
  const matchSheet=book.getSheetByName('Matches'), matchValues=matchSheet.getDataRange().getValues();
  const keptMatches=[], players=new Map(), batting=[], bowling=[], fielding=[];
  matchValues.slice(1).forEach(row=>{
    if(!row[0]||!row[13])return;
    let m;try{m=JSON.parse(String(row[13]));}catch(_){return;}
    if(String(m.teamId)!==TARGET_TEAM_ID)return;
    keptMatches.push(row.slice(0,SCHEMA.Matches.length));
    const addPlayer=p=>{const id=String(p.playerId||p.name);if(!players.has(id))players.set(id,[id,p.name]);};
    (m.innings||[]).forEach(i=>{
      (i.targetBatting||[]).forEach(p=>{addPlayer(p);batting.push([String(m.id),i.inning,TARGET_TEAM_NAME,String(p.playerId||p.name),p.name,p.runs||0,p.balls||0,p.fours||0,p.sixes||0,p.dismissal||'']);});
      (i.targetBowling||[]).forEach(p=>{addPlayer(p);bowling.push([String(m.id),i.inning,TARGET_TEAM_NAME,String(p.playerId||p.name),p.name,p.balls||0,p.maidens||0,p.runs||0,p.wickets||0,p.wides||0,p.noBalls||0]);});
      (i.fielding||[]).forEach(p=>{addPlayer(p);fielding.push([String(m.id),i.inning,TARGET_TEAM_NAME,String(p.playerId||p.name),p.name,p.catches||0,p.runOuts||0,p.stumpings||0]);});
    });
  });
  writeTable(matchSheet,'Matches',keptMatches);
  writeTable(book.getSheetByName('Players'),'Players',[...players.values()]);
  writeTable(book.getSheetByName('Teams'),'Teams',[[TARGET_TEAM_ID,TARGET_TEAM_NAME]]);
  writeTable(book.getSheetByName('Batting'),'Batting',batting);
  writeTable(book.getSheetByName('Bowling'),'Bowling',bowling);
  writeTable(book.getSheetByName('Fielding'),'Fielding',fielding);
}
function writeTable(sheet,name,rows) {
  const headers=SCHEMA[name];sheet.clearContents();sheet.getRange(1,1,1,headers.length).setValues([headers]);
  if(rows.length)sheet.getRange(2,1,rows.length,headers.length).setValues(rows.map(row=>row.slice(0,headers.length)));
}
function output(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
