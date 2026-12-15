export const TRACE_COLORS=[{name:'Blue',value:'#0072B2'},{name:'Green',value:'#00865A'},{name:'Orange',value:'#D56A00'},{name:'Purple',value:'#8549B4'},{name:'Pink',value:'#CC397B'}];
export function traceColor(value){return TRACE_COLORS.find(c=>c.value===value)||TRACE_COLORS[0];}
export function traceUseStatus(trace,candidates){const links=candidates.filter(c=>c.traceIds?.includes(trace.id));return links.some(c=>['applied','reviewed'].includes(c.status))?'Used in takeoff':links.length?'Sent for review':'Saved · not sent';}
