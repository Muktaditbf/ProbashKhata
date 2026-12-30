import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const sample = JSON.parse(readFileSync(new URL('../../shared/sample.json',import.meta.url)))
test('demo inputs label the mock and use different basic rates',()=>{
  assert.equal(sample.label,'synthetic')
  assert.match(sample.offer,/RL-DEMO/)
  assert.match(sample.offer,/Basic USD 345/)
  assert.match(sample.contract,/Basic USD 300/)
})
test('demo budget still explains the eight-month gap',()=>{
  const months=usd=>Math.ceil(sample.cost/(usd*sample.rate-sample.living-sample.family))
  assert.deepEqual([months(345),months(300)],[24,32])
})
