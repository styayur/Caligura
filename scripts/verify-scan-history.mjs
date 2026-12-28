// Compare historical bytes before cdb-scans regenerates the current evidence.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {scanFixture} from './scan-fixture.mjs'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
for (const format of ['tiff', 'png', 'jpeg', 'pdf']) {
  const expected = sha(scanFixture(format))
  for (const version of ['0.4.0', '0.5.0', '0.6.0', '0.7.0', '0.15.0']) {
    const path = 'evidence/' + version + '/scans/spring.' + format
    assert.equal(sha(readFileSync(new URL('../' + path, import.meta.url))), expected, path)
    console.log(expected, path)
  }
}
