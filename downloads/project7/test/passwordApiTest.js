/**
 * ICSI301 Төсөл 7-ын нэмэлт оноо #1-ийн (давсалсан нууц үг) Mocha тест.
 * Ажиллуулахдаа энэ (test) хавтас дотроос:
 *   npm run test:password
 * Веб сервер, MongoDB ажиллаж байх шаардлагагүй.
 */

import assert from 'node:assert/strict';

describe('ICSI301 фото апп: Нууц үгийн API тест', function () {
  // scrypt нь зориуд удаан функц тул хугацааг сунгав.
  this.timeout(20000);

  let icsi301password;

  before(async function () {
    icsi301password = await import('../icsi301password.js');
  });

  describe('makePasswordEntry шалгах', function () {
    it('функцийг экспортолсон байна', function () {
      assert.strictEqual(typeof icsi301password.makePasswordEntry, 'function');
    });

    it('hash, salt-тай объектын Promise буцаана', async function () {
      const promise = icsi301password.makePasswordEntry('TestPassword');
      assert(promise instanceof Promise, 'Promise буцаах ёстой');
      const pwd = await promise;
      assert.match(pwd.hash, /^[0-9a-f]{128}$/, 'hash нь 64 байтын 16-тын бичлэг байх ёстой');
      assert.match(pwd.salt, /^[0-9a-f]{32}$/, 'salt нь 16 байтын 16-тын бичлэг байх ёстой');
    });

    it('дуудах бүрт өөр salt, hash буцаана', async function () {
      const entries = await Promise.all(
        Array.from({ length: 20 }, () => icsi301password.makePasswordEntry('TestPassword'))
      );
      assert.strictEqual(new Set(entries.map((e) => e.salt)).size, 20, 'salt давхардсан');
      assert.strictEqual(new Set(entries.map((e) => e.hash)).size, 20, 'hash давхардсан');
    });
  });

  describe('doesPasswordMatch шалгах', function () {
    it('функцийг экспортолсон байна', function () {
      assert.strictEqual(typeof icsi301password.doesPasswordMatch, 'function');
    });

    it('makePasswordEntry-ийн буцаасан нууц үгийг шалгана', async function () {
      const pwd = await icsi301password.makePasswordEntry('TestPassword');
      assert.strictEqual(
        await icsi301password.doesPasswordMatch(pwd.hash, pwd.salt, 'TestPassword'),
        true
      );
      assert.strictEqual(
        await icsi301password.doesPasswordMatch(pwd.hash, pwd.salt, 'NotTestPassword'),
        false
      );
    });
  });
});
