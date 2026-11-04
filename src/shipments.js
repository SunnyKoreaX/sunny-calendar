export const SHIPMENT_REGIONS=['SA','SE','SU'];
export const SHIPMENT_CHECKS=['shipped','documents','customer','ap'];
export const shipmentDone=s=>SHIPMENT_CHECKS.every(k=>s.checks?.[k]===true);
export const invoiceNumber=s=>`${s.region}-${s.month.slice(2,4)}-${s.month.slice(5)}-${String(s.number).padStart(2,'0')}`;
export function shipmentError(s,others=[],id=null){
 if(!SHIPMENT_REGIONS.includes(s.region)||!Number.isInteger(s.number)||s.number<1||s.number>999)return 'Choose a region and invoice number from 1 to 999.';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||s.date.slice(0,7)!==s.month||!Number.isFinite(+new Date(s.date+'T00:00:00Z'))||new Date(s.date+'T00:00:00Z').toISOString().slice(0,10)!==s.date)return 'The shipment date must be in the selected month.';
 if(!s.company.trim()||!s.carrier.trim())return 'Enter a company and carrier.';
 if(others.some(d=>d.id!==id&&!d.deleted&&d.shipment?.month===s.month&&d.shipment?.region===s.region&&d.shipment?.number===s.number))return 'Two shipments use the same invoice number. Correct the duplicate first.';
 return '';
}
export async function shipmentAPI(action,payload){
 const response=await fetch('/local-api/shipments'+(action?'/'+action:''),{method:payload?'POST':'GET',headers:payload?{'Content-Type':'application/json'}:undefined,body:payload?JSON.stringify(payload):undefined});
 if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Excel testing requires the installed Windows app and Microsoft Excel.');
 const result=await response.json();if(!response.ok)throw Error(result.error||'The Excel test did not finish.');return result;
}
