import test from 'node:test'
import assert from 'node:assert/strict'
import { beispiele } from '../scripts/xrechnung-beispiele.mjs'

test('XRechnung-Beispiele entstehen über Datenbank und Generator', async () => {
  const b = await beispiele()
  assert.equal(Object.keys(b).length, 6)
  for (const [name, xml] of Object.entries(b)) {
    assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/, name)
    assert.match(xml, /<ram:BuyerReference>[^<]+<\/ram:BuyerReference>/, `${name}: BuyerReference (BT-10) leer`)
  }
  assert.match(b['04-behoerde-leitweg-id'], /<ram:BuyerReference>991-12345-67</)
  assert.match(b['05-storno-gutschrift'], /<ram:TypeCode>381<\/ram:TypeCode>[\s\S]*<ram:GrandTotalAmount>165\.41</)
  assert.match(b['06-kleinunternehmer'], /<ram:CategoryCode>E<\/ram:CategoryCode>/)
  // BR-CO-26: ohne USt-IdNr. und Handelsregister braucht es eine Verkäuferkennung (BT-29)
  assert.match(b['06-kleinunternehmer'], /<ram:SellerTradeParty>\s*<ram:ID>156\/123\/45678<\/ram:ID>/)
  assert.doesNotMatch(b['01-privat-oelwechsel'], /<ram:SellerTradeParty>\s*<ram:ID>/)
})
