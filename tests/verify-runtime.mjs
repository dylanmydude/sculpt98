import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {createSculpture} from '../src/runtime/sculpture.js';
import {createLegacyMotion} from '../src/runtime/motion.js';
import {createDefaultConfiguration,applyLegacyPreset} from '../src/configuration/legacy.js';
import {cloneConfiguration} from '../src/configuration/schema.js';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/legacy-baseline.json',import.meta.url)));
const hash=g=>createHash('sha256').update(Buffer.from(g.attributes.position.array.buffer)).update(Buffer.from(g.attributes.normal.array.buffer)).update(Buffer.from(g.attributes.uv.array.buffer)).update(Buffer.from(g.index.array.buffer)).digest('hex');
for(const [name,expected]of Object.entries(fixture.geometry)){
  const [variation,shape]=name.split('/');const d=applyLegacyPreset(createDefaultConfiguration(variation),'shape',shape),runtime=createSculpture(d);
  assert.equal(hash(runtime.object.geometry),expected,`${name}: exact pre-M1 geometry bytes`);
  assert.deepEqual(runtime.object.quaternion.toArray(),d.sculpture.transform.quaternion);runtime.dispose();
}
const d=createDefaultConfiguration(),runtime=createSculpture(d),original=runtime.object.geometry;
let geometryDisposals=0,materialDisposals=0,textureDisposals=0;
original.addEventListener('dispose',()=>geometryDisposals++);runtime.object.material.addEventListener('dispose',()=>materialDisposals++);runtime.object.material.iridescenceThicknessMap.addEventListener('dispose',()=>textureDisposals++);
const surface=applyLegacyPreset(d,'material','pearl');runtime.update(surface);assert.equal(runtime.object.geometry,original);assert.equal(runtime.diagnostics.geometryBuilds,1);
const changed=applyLegacyPreset(surface,'shape','inflated');runtime.update(changed);assert.notEqual(runtime.object.geometry,original);assert.equal(geometryDisposals,1);
const current=runtime.object.geometry;const bad=cloneConfiguration(changed);bad.sculpture.generator.params.width=99;assert.throws(()=>runtime.update(bad));assert.equal(runtime.object.geometry,current);
changed.interaction.turntable=true;runtime.update(changed);
const t2=runtime.evaluate(2);runtime.evaluate(7);assert.deepEqual(runtime.evaluate(2),t2);assert.deepEqual(runtime.evaluate(0),changed.sculpture.transform.quaternion);assert.deepEqual(runtime.evaluate(4,{motion:false}),changed.sculpture.transform.quaternion);
assert.throws(()=>runtime.evaluate(-1));assert.throws(()=>runtime.evaluate(Infinity));
const motion=createLegacyMotion(changed);motion.rotation.start();motion.rotation.drag(30,40);motion.rotation.end();const saved=motion.orientation();motion.reset(saved);assert.deepEqual(motion.orientation(),saved);
current.addEventListener('dispose',()=>geometryDisposals++);runtime.dispose();runtime.dispose();assert.equal(geometryDisposals,2);assert.equal(materialDisposals,1);assert.equal(textureDisposals,1);assert.throws(()=>runtime.update(d));
console.log('PASS: 12 byte-exact legacy geometry fixtures; material-only invalidation, atomic rejection, exact-time legacy turntable, serialized orientation and idempotent resource ownership.');
