import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySignature } from './config/razorpay.js';
import { indianMobile } from './controllers/bookingController.js';

test('verifySignature accepts a Razorpay HMAC and rejects tampering', () => {
  const secret = 'test_secret';
  const payload = 'order_123|pay_456';
  const sig = createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(verifySignature(payload, sig, secret), true);
  assert.equal(verifySignature(Buffer.from(payload), sig, secret), true);
  assert.equal(verifySignature('order_123|pay_999', sig, secret), false);
  assert.equal(verifySignature(payload, sig, 'other_secret'), false);
  assert.equal(verifySignature(payload, sig.slice(2), secret), false);
  assert.equal(verifySignature(payload, 'zz' + sig.slice(2), secret), false);
  assert.equal(verifySignature(payload, undefined, secret), false);
});

test('Indian mobile numbers normalize to +91XXXXXXXXXX', () => {
  for (const ok of ['9876543210', '+91 98765 43210', '098765-43210', '919876543210']) {
    assert.equal(indianMobile.parse(ok), '+919876543210');
  }
  for (const bad of ['12345', '5876543210', '+1 415 555 0100', '99876543210']) {
    assert.equal(indianMobile.safeParse(bad).success, false, bad);
  }
});
