import test from 'node:test'; import assert from 'node:assert/strict';
import {normalisiereTheme,navAktiv,navFiltern} from '../src/lib/design.js';
const groups=[{gruppe:'Geld',links:[['/bank','bank','Bank'],['/rechnungen','r','Rechnungen']]},{links:[['/','home','Übersicht']]}];
test('Theme erlaubt nur bekannte Werte',()=>{for(const x of ['auto','hell','dunkel'])assert.equal(normalisiereTheme(x),x);for(const x of [null,'dark','',42])assert.equal(normalisiereTheme(x),'auto')});
test('Navigation erkennt Unterseiten, nicht Präfixkollisionen',()=>{assert.equal(navAktiv('/bank/1','/bank'),true);assert.equal(navAktiv('/banking','/bank'),false);assert.equal(navAktiv('/bank','/'),false);assert.equal(navAktiv('/','/'),true)});
test('Navigation filtert Gruppen und Begriffe',()=>{assert.deepEqual(navFiltern(groups,' GELD rechn ').map(g=>g.links[0][0]),['/rechnungen']);assert.deepEqual(navFiltern(groups,'unbekannt'),[]);assert.deepEqual(navFiltern(groups,''),groups);assert.equal(groups[0].links.length,2)});
