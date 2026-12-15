// Conservative interpretation of explicit plan labels. No unlabeled geometry is inferred.
export function cleanText(text) {
  return String(text || '').replace(/[′’‘]/g,"'").replace(/[″“”]/g,'"').replace(/²/g,'2').replace(/\u00a0/g,' ').replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
}
const rounded=n=>Math.round(n*1000)/1000;
export function lengthFeet(text, allowBare=false) {
  const s=cleanText(text).replace(/,/g,'');
  let m=s.match(/(-?\d+(?:\.\d+)?)\s*(?:'|feet\b|foot\b|ft\b)\s*(?:-?\s*(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*(?:"|in\b|inches\b))?/i);
  if(m) return rounded(Number(m[1])+(Number(m[2]||0)+(m[3]?Number(m[3])/Number(m[4]):0))/12);
  m=s.match(/(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*(?:"|inches\b|in\b)/i);
  if(m)return rounded((Number(m[1])+(m[2]?Number(m[2])/Number(m[3]):0))/12);
  m=s.match(/(\d+(?:\.\d+)?)\s*(mm|cm|meters?|metres?|m)\b/i);
  if(m)return rounded(Number(m[1])*(m[2].toLowerCase()==='mm'?0.003280839895:m[2].toLowerCase()==='cm'?0.03280839895:3.280839895));
  if(allowBare&&/^\s*\d+(?:\.\d+)?\s*(?:LF)?\s*$/i.test(s))return Number(s.replace(/LF/i,''));
  return null;
}
export function areaFeet(text) {
  const s=cleanText(text).replace(/,/g,'');
  const m=s.match(/(\d+(?:\.\d+)?)\s*(SF\b|sq\.?\s*ft\.?\b|sqft\b|square feet\b|ft2\b|m2\b|sq\.?\s*m\b)/i);
  return m?rounded(Number(m[1])*(/m/i.test(m[2])?10.763910417:1)):null;
}
export function findLevel(text) {
  const s=cleanText(text);
  const found=[];
  if(/\b(lower|basement|bsmt)\b/i.test(s))found.push('Lower');
  if(/\b(main|first|1st|ground)\b/i.test(s))found.push('Main');
  if(/\b(upper|second|2nd)\b/i.test(s))found.push('Upper');
  return found.length===1?found[0]:'';
}
function unitValue(text,unit) {
  if(unit==='SF')return areaFeet(text);
  const explicit=lengthFeet(text);if(explicit!==null)return explicit;const lf=text.match(/([\d,]+(?:\.\d+)?)\s*LF\b/i);if(lf)return Number(lf[1].replace(/,/g,''));
  const m=text.match(/(?:[:=]\s*)([\d,]+(?:\.\d+)?)\s*(?:LF)?\s*$/i);
  return m&&(/\bLF\b|\(ft\)|\bfeet\b/i.test(text))?Number(m[1].replace(/,/g,'')):null;
}
const lengthRules=[
 ['ext',/\b(?:exterior|ext\.?|outside)\s+wall\s+(?:length|total|perimeter)\b/i],
 ['interior',/\b(?:interior|int\.?)\s+wall\s+(?:length|total)\b/i],
 ['plumb',/\bplumbing\s+wall\s+(?:length|total)\b/i],
 ['bearing',/\bbearing\s+wall\s+(?:length|total)\b/i],
 ['tall',/\b(?:exterior\s+)?tall\s+wall\s+(?:length|total)\b/i],
 ['common',/\b(?:common|fire)\s+wall\s+(?:length|total)\b/i],
 ['green',/\b(?:green drywall|moisture resistant)\s+wall\s+(?:length|total)\b/i]
];
export function extractSuggestions(sections) {
  const candidates=[], warnings=[];let serial=0;
  const add=(section,line,rest)=>candidates.push({id:`candidate-${++serial}`,page:section.page,evidence:line.slice(0,500),method:section.method||'PDF text',selected:section.method!=='OCR',status:'pending',...rest});
  for(const section of sections){
    const lines=section.lines.map(cleanText).filter(Boolean);
    const titleLevels=lines.filter(x=>/\b(?:floor plan|level plan|area summary|area schedule)\b/i.test(x)).map(findLevel).filter(Boolean);
    const unique=[...new Set(titleLevels)];const pageLevel=unique.length===1?unique[0]:'';
    for(const line of lines){
      let matched=false;
      const level=findLevel(line)||pageLevel;
      const area=areaFeet(line);
      if(area!==null&&area>0){
        let key='';
        if(/\bgarage\b/i.test(line))key=level==='Lower'?'garageLower':'garageMain';
        else if(/\b(?:living|heated|finished)\s+(?:floor\s+)?(?:area|space)|\b(?:main|upper|lower|first|second|basement)\s+(?:floor|level)\s+(?:area|living)\b/i.test(line)&&level)key='living'+level;
        else if(/\broof\s+(?:surface\s+)?area\b/i.test(line))key='roofArea';
        if(key){add(section,line,{group:'measurements',key,value:area,unit:'SF',reason:key==='garageMain'&&!level?'Garage area; main level assumed—confirm level.':'Explicitly labeled area'});matched=true;}
      }
      const length=unitValue(line,'LF');
      if(length!==null&&length>=0){
        let key='';
        if(/\bgarage\s+wall\s+(?:length|total|perimeter)\b/i.test(line)&&/\b(?:minus|less|net|excluding)\b.*(?:overhead|OH|doors)/i.test(line))key='garageWall';
        else if(/\b(?:eaves?|gables?)\b/i.test(line)&&/\b(?:length|total|perimeter|LF)\b/i.test(line))key=/eave/i.test(line)?'eaves':'gables';
        else if(level){for(const [prefix,re]of lengthRules)if(re.test(line)){key=prefix+level;break;}}
        if(key){add(section,line,{group:'measurements',key,value:length,unit:'LF',reason:'Explicitly labeled length'});matched=true;}
        if(/\b(?:ridge|valley)\s+(?:length|total)\b/i.test(line)){
          add(section,line,{group:'roof',key:/ridge/i.test(line)?'ridge':'valley',value:length,unit:'LF',reason:'Explicit roof length'});matched=true;
        }
        if(/\b(?:wall|ceiling)\s+height\b/i.test(line)&&level){add(section,line,{group:'walls',key:level.toLowerCase()+'Height',value:length,unit:'ft',reason:'Labeled height; confirm wall height versus ceiling height'});matched=true;}
      }
      const pitch=line.match(/\b(?:roof\s+pitch|roof\s+slope|pitch)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:\/|:|in\s*)\s*(12)\b/i);
      if(pitch){add(section,line,{group:'roof',key:'pitchRise',value:Number(pitch[1]),unit:'in',reason:'Roof pitch rise; run is 12 inches'});add(section,line,{group:'roof',key:'pitchRun',value:12,unit:'in',reason:'Roof pitch run'});matched=true;}
      for(const [key,re] of [['name',/^(?:project\s*(?:name|title)|project)\s*:\s*(.{3,100})$/i],['customer',/^(?:client|customer|owner)\s*(?:name)?\s*:\s*(.{3,100})$/i],['job',/^(?:job|project)\s*(?:no\.?|number|#)\s*[:#]?\s*(.{1,60})$/i],['revision',/^(?:plan revision|revision|date drawn)\s*:\s*(.{1,60})$/i]]){
        const m=line.match(re);if(m){add(section,line,{group:'project',key,value:m[1],unit:'',reason:'Labeled project information'});matched=true;}
      }
      if(/\b(?:scale|detail|section)\b/i.test(line))continue;
      for(const m of line.matchAll(/\bGW(\d)(\d)(\d)(\d)\b/gi)){
        const width=Number(m[1])+Number(m[2])/12,height=Number(m[3])+Number(m[4])/12;
        if(width&&height)add(section,line,{group:'opening',key:m[0].toUpperCase(),value:1,unit:'pcs',selected:false,opening:{level:level||'Main',kind:'Window',type:'',size:m[0].toUpperCase(),width:rounded(width),height:rounded(height),location:'',qty:1,swing:'',ply:'',header:''},reason:'Window code detected. Verify level, location and quantity; repeated labels are not counted.'});
      }
      const door=line.match(/\bdoor\s*(?:size)?\s*[:=]?\s*(\d)\/(\d{1,2})\b(?:\s*[x×]\s*(\d)\/(\d{1,2})\b)?/i);
      if(door&&Number(door[2])<12&&(!door[4]||Number(door[4])<12))add(section,line,{group:'opening',key:'Door '+door[1]+'/'+door[2],value:1,unit:'pcs',selected:false,opening:{level:level||'Main',kind:'Door',type:'',size:door[1]+'/'+door[2],width:rounded(Number(door[1])+Number(door[2])/12),height:door[3]?rounded(Number(door[3])+Number(door[4])/12):6.667,location:'',qty:1,swing:'',ply:'',header:''},reason:door[3]?'Printed door width and height detected; verify quantity, level and location.':'Door width detected. Height defaults to 6 ft 8 in; verify quantity, level and location.'});
      if(!matched){
        const raw=[...line.matchAll(/\b\d+(?:\.\d+)?\s*'\s*(?:-?\s*\d+(?:\.\d+)?(?:\s+\d+\/\d+)?\s*")?/g)];
        for(const m of raw.slice(0,6)){
          const value=lengthFeet(m[0]);if(value>0)add(section,line,{group:'',key:'',value,unit:'LF',selected:false,reason:'Unassigned printed dimension. Choose its destination only after checking the plan.'});
        }
      }
    }
  }
  const seen=new Set();const dedup=candidates.filter(c=>{const k=[c.group,c.key,c.value,c.page,c.group==='opening'?'':c.evidence].join('|');if(seen.has(k))return false;seen.add(k);return true;});
  const fields=new Map();for(const c of dedup){if(!c.group||c.group==='opening')continue;const k=c.group+'.'+c.key;const v=fields.get(k)||new Set();v.add(String(c.value));fields.set(k,v);}
  for(const c of dedup)if(fields.get(c.group+'.'+c.key)?.size>1){c.selected=false;c.reason='Conflicting values found for this field. Review each source before choosing one.';c.conflict=true;}
  if(!dedup.length)warnings.push('No supported labeled fields or foot/inch dimensions were found. Try OCR for scanned pages or enter measurements manually.');
  if(dedup.length>500)warnings.push('Showing the first 500 suggestions. Analyze a smaller page range for the rest.');
  for(const c of dedup){let h=2166136261;for(const ch of [c.group,c.key,c.value,c.page,c.evidence].join('|')){h=Math.imul(h^ch.charCodeAt(0),16777619);}c.id='candidate-'+(h>>>0).toString(16);}
  return {candidates:dedup.slice(0,500),warnings};
}
export function applySuggestions(project,plan,definitions,replaceExisting=false) {
  const allowed=new Map(definitions.map(d=>[d.group+'.'+d.key,d]));let applied=0,skipped=0;
  project.planSources ||= {};
  const pending=plan.candidates.filter(c=>c.selected&&c.status!=='applied'&&c.status!=='reviewed');
  const conflicts=new Set();for(const c of pending){if(!c.group||c.group==='opening')continue;const others=pending.filter(d=>d.group===c.group&&d.key===c.key);if(new Set(others.map(d=>String(d.value))).size>1)conflicts.add(c.group+'.'+c.key);}
  for(const c of pending){
    if(c.group==='opening'&&c.opening){
      if(project.doors.some(d=>d.planSource===plan.id+':'+c.id)){skipped++;continue;}
      const qty=Number(c.value);if(!Number.isInteger(qty)||qty<1){skipped++;continue;}
      if(!['Lower','Main','Upper'].includes(c.opening.level)||!['Door','Window'].includes(c.opening.kind)||![c.opening.width,c.opening.height].every(n=>Number.isFinite(Number(n))&&Number(n)>0)){skipped++;continue;}
      project.doors.push({...c.opening,qty,planSource:plan.id+':'+c.id,rough:true});
    }else{
      const target=c.group+'.'+c.key,def=allowed.get(target);
      if(!def||conflicts.has(target)||(!(c.unit===def.unit||['ft','LF'].includes(c.unit)&&['ft','LF'].includes(def.unit)))){skipped++;continue;}
      const obj=c.group==='project'?project:project[c.group];if(!obj){skipped++;continue;}
      if(!replaceExisting&&obj[c.key]!==undefined&&obj[c.key]!==null&&obj[c.key]!==''){skipped++;continue;}
      let value=c.value;
      if(def.numeric){value=Number(value);if(String(c.value).trim()===''||!Number.isFinite(value)||value<0){skipped++;continue;}}
      else {value=String(value).trim();if(!value){skipped++;continue;}}
      obj[c.key]=value;
      project.planSources[target]={planId:plan.id,fileName:plan.name,page:c.page,evidence:c.evidence,method:c.method,reviewed:false,candidateId:c.id,value};
    }
    c.status='applied';c.selected=false;applied++;
  }
  return {applied,skipped};
}
