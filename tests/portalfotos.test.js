import test from 'node:test'
import assert from 'node:assert/strict'
import {fotoTeilbar,portalFotos} from '../src/lib/portalfotos.js'
const f={art:'schaden',bild:'data:image/jpeg;base64,YQ=='}
test('nur erlaubte Fotoarten',()=>{assert.equal(fotoTeilbar(f),true);assert.equal(fotoTeilbar({...f,art:'tacho'}),false)})
test('keine externen oder SVG Bilder',()=>{assert.equal(fotoTeilbar({...f,bild:'https://example.com/a.jpg'}),false);assert.equal(fotoTeilbar({...f,bild:'data:image/svg+xml;base64,YQ=='}),false)})
test('begrenzte Galerie',()=>{assert.equal(portalFotos(Array(25).fill(f)).length,20);assert.deepEqual(portalFotos(null),[])})
