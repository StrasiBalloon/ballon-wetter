/* Web-Worker-Attrappe für Node (Tests, Messungen): new Worker('alpw.js') startet einen worker_threads-Faden mit self, importScripts und postMessage
   wie im Browser. Dateien kommen aus dem Projektordner. Nutzung: require('./tools/nodeworker.js').install() vor dem Laden der App. */
const path = require('path'), { Worker: TW } = require('worker_threads'), ROOT = path.join(__dirname, '..');
const BOOT = `const {parentPort,workerData}=require('worker_threads'),vm=require('vm'),fs=require('fs'),path=require('path');
globalThis.self=globalThis;globalThis.importScripts=(...u)=>{for(const x of u){const f=path.join(workerData.root,String(x).replace(/^[a-z]+:\\/\\/[^/]+\\//,'').split('?')[0]);vm.runInThisContext(fs.readFileSync(f,'utf8'),{filename:f})}};
globalThis.postMessage=(m,tr)=>parentPort.postMessage(m,tr);parentPort.on('message',m=>{if(self.onmessage)self.onmessage({data:m})});
vm.runInThisContext(fs.readFileSync(workerData.file,'utf8'),{filename:workerData.file});`;
class NodeWorker {
  constructor(url) { const file = path.join(ROOT, String(url).split('?')[0]); this._w = new TW(BOOT, { eval: true, workerData: { root: ROOT, file } }); this._w.unref();
    this._w.on('message', d => this.onmessage && this.onmessage({ data: d })); this._w.on('error', e => this.onerror && this.onerror(e)); NodeWorker.n++ }
  postMessage(m, tr) { this._w.postMessage(m, tr) }
  terminate() { this._w.terminate() }
}
NodeWorker.n = 0;
module.exports = { NodeWorker, install: () => { globalThis.Worker = NodeWorker; return NodeWorker } };
