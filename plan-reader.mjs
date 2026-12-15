const __B=new URL('./',import.meta.url).href;
import {extractSuggestions} from './plan-core.mjs';
let tesseractScript;
function loadOCR(){
  if(window.Tesseract)return Promise.resolve(window.Tesseract);
  tesseractScript ||= new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=__B+'vendor/ocr/tesseract.min.js';script.onload=()=>resolve(window.Tesseract);script.onerror=()=>{tesseractScript=null;reject(new Error('Text-recognition tools could not load. Please try again.'));};document.head.append(script);});
  return tesseractScript;
}
export function linesFromItems(items){
  // Keep distant drawing columns separate; join text fragments along the same baseline.
  const rows=[];
  for(const item of items){if(!item.str?.trim())continue;const x=item.transform[4],y=item.transform[5],h=Math.max(3,Math.abs(item.height||item.transform[3]||8));
    const row=rows.find(r=>Math.abs(r.y-y)<Math.min(r.h,h)*0.35);
    const part={text:item.str,x,width:item.width||0,h};if(row)row.parts.push(part);else rows.push({y,h,parts:[part]});
  }
  const lines=[];
  for(const row of rows.sort((a,b)=>b.y-a.y)){let text='',end=null;for(const p of row.parts.sort((a,b)=>a.x-b.x)){
    if(end!==null&&p.x-end>Math.max(55,p.h*8)){if(text.trim())lines.push(text.trim());text='';}
    const gap=end===null?0:p.x-end;text+=(text&&gap>p.h*0.12?' ':'')+p.text;end=p.x+p.width;
  }if(text.trim())lines.push(text.trim());}
  return lines;
}
export async function analyzePDF(file,options,progress,signal){
  const pdfjs=await import(__B+'vendor/pdf/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc=__B+'vendor/pdf/pdf.worker.min.mjs';
  const bytes=await file.arrayBuffer();if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  const task=pdfjs.getDocument({data:bytes,isEvalSupported:false,cMapUrl:__B+'vendor/pdf/cmaps/',cMapPacked:true,standardFontDataUrl:__B+'vendor/pdf/standard_fonts/',wasmUrl:__B+'vendor/pdf/wasm/'});
  let pdf,ocr;const stop=()=>{task.destroy().catch(()=>{});if(ocr)ocr.terminate().catch(()=>{});};signal.addEventListener('abort',stop,{once:true});
  const sections=[],warnings=[];let ocrPages=0;
  try{
    pdf=await task.promise;
    const start=Number(options.start)||1,end=options.end?Number(options.end):pdf.numPages;
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>pdf.numPages)throw new Error(`Choose a page range between 1 and ${pdf.numPages}.`);
    if(end-start+1>80)throw new Error('Analyze up to 80 pages at a time. Choose a smaller page range.');
    for(let n=start;n<=end;n++){
      if(signal.aborted)throw new DOMException('Cancelled','AbortError');
      progress(`Reading page ${n} of ${pdf.numPages}…`,(n-start)/(end-start+1));
      const page=await pdf.getPage(n);let lines=[],method='PDF text';
      try{lines=linesFromItems((await page.getTextContent()).items);}catch{warnings.push(`Page ${n}: embedded text could not be read.`);}
      if(options.forceOCR||(options.ocr&&lines.join('').length<40)){
        progress(`Recognizing text on page ${n}…`,(n-start)/(end-start+1));
        try{
          if(!ocr){const Tesseract=await loadOCR();ocr=await Tesseract.createWorker('eng',1,{workerPath:__B+'vendor/ocr/worker.min.js',corePath:__B+'vendor/ocr/tesseract-core-lstm.wasm.js',langPath:__B+'vendor/ocr',logger:m=>{if(m.status==='recognizing text')progress(`OCR page ${n}: ${Math.round(m.progress*100)}%`,(n-start+m.progress)/(end-start+1));}});await ocr.setParameters({tessedit_pageseg_mode:'11'});}
          if(signal.aborted)throw new DOMException('Cancelled','AbortError');
          const base=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(3,3500/Math.max(base.width,base.height))});
          const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
          try{await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const result=await ocr.recognize(canvas);lines=result.data.text.split(/\r?\n/);method='OCR';ocrPages++;}
          finally{canvas.width=0;canvas.height=0;}
        }catch(error){if(signal.aborted)throw new DOMException('Cancelled','AbortError');warnings.push(`Page ${n}: OCR failed. ${error.message||'Try exporting a text-based PDF.'}`);}
      }
      if(!lines.join('').trim())warnings.push(`Page ${n}: no readable text found. Enable OCR or use a clearer PDF.`);
      sections.push({page:n,lines,method});page.cleanup();
    }
    const result=extractSuggestions(sections);
    return {...result,warnings:[...warnings,...result.warnings],pageCount:pdf.numPages,range:`${start}–${end}`,ocrPages,text:sections.map(s=>`PAGE ${s.page} · ${s.method}\n${s.lines.join('\n')}`).join('\n\n').slice(0,80000)};
  }catch(error){if(signal.aborted)throw new DOMException('Cancelled','AbortError');if(error.name==='PasswordException')throw new Error('This PDF is password protected. Upload an unlocked copy.');throw error;}
  finally{signal.removeEventListener('abort',stop);if(ocr)await ocr.terminate().catch(()=>{});await task.destroy().catch(()=>{});}
}
