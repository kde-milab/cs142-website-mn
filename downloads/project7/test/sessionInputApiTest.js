/**
 * ICSI301 Төсөл 7-ын сесшн ба оролтын API-гийн Mocha тест. Ажиллуулахдаа энэ
 * (test) хавтас дотроос:
 *   npm install     (анх удаа)
 *   npm test
 *
 * Тест ажиллуулахаас өмнө MongoDB болон веб сервер ажиллаж байх ёстой бөгөөд
 * өгөгдлийн санг node loadDatabase.js командаар ачаалсан байх ёстой. Энэ тест
 * өгөгдлийн санд сэтгэгдэл, зураг, хэрэглэгч нэмдэг тул дахин ажиллуулах бүрийн
 * өмнө loadDatabase.js-ийг ажиллуулна.
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const baseUrl = 'http://localhost:3000';

// Хариунд хэзээ ч байж болохгүй шинжүүд
const secretProperties = ['password', 'password_digest', 'salt'];

/**
 * Веб серверт хүсэлт явуулж, HTTP төлөв, хариу, сесшний күүкийг буцаана.
 * body нь FormData бол multipart, бусад объект бол JSON хэлбэрээр илгээнэ.
 */
async function send(method, path, { body, cookie } = {}) {
  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }
  let payload = body;
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(baseUrl + path, { method, headers, body: payload });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  const setCookie = response.headers.getSetCookie().find((c) => c.startsWith('connect.sid='));
  return { status: response.status, data, cookie: setCookie?.split(';')[0] };
}

/**
 * Хүсэлт явуулж, HTTP төлөв нь хүлээсэн утгатай тэнцүү эсэхийг шалгана.
 */
async function expectStatus(status, method, path, options) {
  const result = await send(method, path, options);
  assert.strictEqual(result.status, status, method + ' ' + path + ' хариултын төлөв буруу');
  return result;
}

function assertNoSecrets(data) {
  const leaked = secretProperties.filter((key) => key in data);
  assert.strictEqual(leaked.length, 0, 'хариунд нууц мэдээлэл байна: ' + leaked);
}

/**
 * enkhbayar хэрэглэгчээр нэвтэрч, сесшний күүки, _id болон хариуг буцаана.
 */
async function login() {
  const { data, cookie } = await expectStatus(200, 'POST', '/admin/login', {
    body: { login_name: 'enkhbayar', password: 'weak' },
  });
  assert(cookie, 'хариунд express-session-ий күүки алга');
  assert(data._id, 'хариунд хэрэглэгчийн _id алга');
  return { cookie, userId: data._id, data };
}

function logout(cookie) {
  return expectStatus(200, 'POST', '/admin/logout', { body: {}, cookie });
}

describe('ICSI301 фото апп: Сесшн ба оролтын API тест', function () {
  describe('/admin/login, /admin/logout шалгах', function () {
    let cookie;

    it('нэвтрээгүй үед хэрэглэгчдийн жагсаалтад 401 буцаана', async function () {
      await expectStatus(401, 'GET', '/user/list');
    });

    it('нэвтрээгүй үед хэрэглэгчийн дэлгэрэнгүйд 401 буцаана', async function () {
      await expectStatus(401, 'GET', '/user/1');
    });

    it('нэвтрээгүй үед хэрэглэгчийн зурагт 401 буцаана', async function () {
      await expectStatus(401, 'GET', '/photosOfUser/1');
    });

    it('нэвтрээгүй үед сэтгэгдэл нэмэхэд 401 буцаана', async function () {
      await expectStatus(401, 'POST', '/commentsOfPhoto/1', { body: { comment: 'test' } });
    });

    it('нэвтрээгүй үед зураг нэмэхэд 401 буцаана', async function () {
      await expectStatus(401, 'POST', '/photos/new', { body: {} });
    });

    it('нэвтрээгүй үед гарахад 400 буцаана', async function () {
      await expectStatus(400, 'POST', '/admin/logout', { body: {} });
    });

    it('байхгүй login_name-ээр нэвтрүүлэхгүй', async function () {
      await expectStatus(400, 'POST', '/admin/login', {
        body: { login_name: 'notValid', password: 'weak' },
      });
    });

    it('буруу нууц үгээр нэвтрүүлэхгүй', async function () {
      await expectStatus(400, 'POST', '/admin/login', {
        body: { login_name: 'enkhbayar', password: 'wrong' },
      });
    });

    it('зөв нууц үгээр нэвтрүүлнэ, хариунд нууц үг байхгүй', async function () {
      const result = await login();
      cookie = result.cookie;
      assertNoSecrets(result.data);
    });

    it('нэвтэрсэн үед хэрэглэгчдийн жагсаалтыг авч чадна', async function () {
      await expectStatus(200, 'GET', '/user/list', { cookie });
    });

    it('нэвтэрсэн үед гарч чадна', async function () {
      await logout(cookie);
    });

    it('гарсны дараа хуучин күүкигээр хандахад 401 буцаана', async function () {
      await expectStatus(401, 'GET', '/user/list', { cookie });
    });
  });

  describe('POST /commentsOfPhoto/:photo_id шалгах', function () {
    const newCommentText = 'Энэ бол шинэ сэтгэгдэл ' + Date.now();
    let cookie;
    let userId;
    let photo;

    it('нэвтэрч, зургаа авч чадна', async function () {
      ({ cookie, userId } = await login());
      const { data: photos } = await expectStatus(200, 'GET', '/photosOfUser/' + userId, { cookie });
      photo = photos[0];
      assert(photo, 'зураг олдсонгүй');
    });

    it('хоосон сэтгэгдэлд 400 буцаана', async function () {
      await expectStatus(400, 'POST', '/commentsOfPhoto/' + photo._id, {
        body: { comment: '' },
        cookie,
      });
    });

    it('эхний зурагт сэтгэгдэл нэмж чадна', async function () {
      await expectStatus(200, 'POST', '/commentsOfPhoto/' + photo._id, {
        body: { comment: newCommentText },
        cookie,
      });
    });

    it('зураг нэг сэтгэгдлээр нэмэгдсэн, зохиогч нь зөв', async function () {
      const { data: photos } = await expectStatus(200, 'GET', '/photosOfUser/' + userId, { cookie });
      const newPhoto = photos.find((p) => p._id === photo._id);
      assert(newPhoto, 'зураг олдсонгүй');
      assert.strictEqual(newPhoto.comments.length, photo.comments.length + 1);
      const comment = newPhoto.comments.find((c) => c.comment === newCommentText);
      assert(comment, 'шинэ сэтгэгдэл олдсонгүй');
      assert.strictEqual(comment.user._id, userId);
      assert(!Number.isNaN(new Date(comment.date_time).valueOf()), 'сэтгэгдлийн огноо буруу');
    });

    it('гарч чадна', async function () {
      await logout(cookie);
    });
  });

  describe('POST /photos/new шалгах', function () {
    let cookie;
    let userId;
    let photosBefore;

    async function getPhotos() {
      const { data } = await expectStatus(200, 'GET', '/photosOfUser/' + userId, { cookie });
      return data;
    }

    async function upload() {
      const bytes = await readFile(new URL('./testPhoto.jpg', import.meta.url));
      const form = new FormData();
      form.append('uploadedphoto', new Blob([bytes], { type: 'image/jpeg' }), 'testPhoto.jpg');
      await expectStatus(200, 'POST', '/photos/new', { body: form, cookie });
    }

    it('нэвтэрч, зургаа авч чадна', async function () {
      ({ cookie, userId } = await login());
      photosBefore = await getPhotos();
    });

    it('файлгүй хүсэлтэд 400 буцаана', async function () {
      const form = new FormData();
      form.append('note', 'файл алга');
      await expectStatus(400, 'POST', '/photos/new', { body: form, cookie });
    });

    it('ижил нэртэй хоёр зураг нэмж чадна', async function () {
      await upload();
      await upload();
    });

    it('нэмсэн зургууд өвөрмөц нэртэй, /images/ замаар татагдана', async function () {
      const oldIds = photosBefore.map((p) => p._id);
      const added = (await getPhotos()).filter((p) => !oldIds.includes(p._id));
      assert.strictEqual(added.length, 2, 'нэмсэн зургийн тоо буруу');
      assert.notStrictEqual(added[0].file_name, added[1].file_name, 'файлын нэр давхардсан');
      for (const photo of added) {
        assert.strictEqual(photo.user_id, userId);
        const response = await fetch(baseUrl + '/images/' + encodeURIComponent(photo.file_name));
        await response.arrayBuffer();
        assert.strictEqual(response.status, 200);
        // Зураг олдоогүй үед сервер index.html буцаадаг тул төрлийг нь шалгана.
        assert.match(response.headers.get('content-type'), /^image\//, 'зураг биш зүйл буцаалаа');
      }
    });

    it('гарч чадна', async function () {
      await logout(cookie);
    });
  });

  describe('POST /user шалгах', function () {
    const loginName = 'u' + Date.now();
    const newUser = {
      login_name: loginName,
      password: 'weak2',
      first_name: 'Fn' + loginName,
      last_name: 'Ln' + loginName,
      location: 'Loc' + loginName,
      description: 'Desc' + loginName,
      occupation: 'Occ' + loginName,
    };

    for (const key of ['login_name', 'password', 'first_name', 'last_name']) {
      it(key + ' хоосон бол 400 буцаана', async function () {
        // Шалгаж буй талбараас бусад нь давхардаагүй, зөв утгатай.
        const body = { ...newUser, login_name: loginName + key, [key]: '' };
        await expectStatus(400, 'POST', '/user', { body });
      });
    }

    it('шинэ хэрэглэгч бүртгэж чадна, хариунд нууц үг байхгүй', async function () {
      const { data } = await expectStatus(200, 'POST', '/user', { body: newUser });
      assert.strictEqual(data.login_name, loginName, 'хариунд login_name алга');
      assertNoSecrets(data);
    });

    it('давхардсан login_name-д 400 буцаана', async function () {
      await expectStatus(400, 'POST', '/user', { body: newUser });
    });

    it('шинэ хэрэглэгч нэвтэрч чадна', async function () {
      const { cookie } = await expectStatus(200, 'POST', '/admin/login', {
        body: { login_name: loginName, password: newUser.password },
      });
      await logout(cookie);
    });
  });
});
