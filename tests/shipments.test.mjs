import test from 'node:test';
import assert from 'node:assert/strict';
import {shipmentDone,invoiceNumber,shipmentError} from '../src/shipments.js';
const shipment={month:'2026-11',region:'SE',number:1,date:'2026-11-04',company:'SAMPLE ABC',carrier:'DHL',checks:{}};
test('shipment turns complete only after shipment, documents, customer and AP are all confirmed',()=>{
 assert.equal(shipmentDone(shipment),false);
 assert.equal(shipmentDone({...shipment,checks:{shipped:true,documents:true,customer:true}}),false);
 assert.equal(shipmentDone({...shipment,checks:{shipped:true,documents:true,customer:true,ap:true}}),true);
});
test('invoice identities and dates are validated across monthly slates',()=>{
 assert.equal(invoiceNumber(shipment),'SE-26-11-01');assert.equal(shipmentError(shipment),'');
 assert.ok(shipmentError({...shipment,date:'2026-12-01'}));assert.ok(shipmentError({...shipment,date:'2026-11-31'}));
 assert.ok(shipmentError(shipment,[{id:'another',shipment}]));
 assert.equal(shipmentError({...shipment,month:'2026-12',date:'2026-12-01'},[{id:'another',shipment}]),'');
});
