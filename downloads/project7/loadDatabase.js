/**
 * Энэ Node.js программ ICSI301 Төсөл 7-ын модель өгөгдлийг Mongoose-оор
 * тодорхойлсон объект болгон MongoDB өгөгдлийн санд ачаална. Ажиллуулахдаа:
 *     node loadDatabase.js
 * Ажиллуулахаас өмнө localhost дээр MongoDB ажиллаж байгаа эсэхийг шалгаарай.
 *
 * Өгөгдлийг Төсөл 6-тай ижил 'icsi301project6' нэртэй MongoDB өгөгдлийн сангийн
 * User, Photo, SchemaInfo цуглуулгуудад ачаална. Сэтгэгдлүүд (Comment)
 * харьяалагдах зурагныхаа дотор хадгалагдана. Эдгээр цуглуулгад өмнө нь байсан
 * бүх объектыг устгана. Тиймээс олон удаа ажиллуулахад аюулгүй.
 *
 * Төсөл 6-аас ялгаатай нь хэрэглэгч бүрт нэвтрэх нэр (login_name) болон "weak"
 * гэсэн нууц үг оноодог. Mongoose нь схемд зарлаагүй шинжийг хадгалдаггүй тул
 * эдгээр нь schema/user.js-д нэмсний дараа л өгөгдлийн санд орно:
 *   - password шинжтэй схем (Даалгавар 4): нууц үгийг тэр чигээр нь хадгална.
 *   - password_digest, salt шинжтэй схем (Нэмэлт оноо #1): нууц үгийг
 *     icsi301password.js-ийн makePasswordEntry функцээр хувиргаж хадгална.
 * Аль ч тохиолдолд энэ файлыг өөрчлөх шаардлагагүй.
 */

// Өгөгдлийн санд хадгалах схемийг Mongoose-оор тодорхойлно.
import mongoose from 'mongoose';

// Өмнөх төслүүдэд ашигласан "шидэт" модель өгөгдөл.
import icsi301models from './src/modelData/photoApp.js';

// User, Photo, SchemaInfo-гийн Mongoose схемийг ачаална.
import User from './schema/user.js';
import Photo from './schema/photo.js';
import SchemaInfo from './schema/schemaInfo.js';

const mongoUrl = 'mongodb://127.0.0.1/icsi301project6';
const versionString = '1.0';
const defaultPassword = 'weak';

// Хэрэглэгчийн овгийг (last_name) латин үсгээр бичсэн нэвтрэх нэр.
const loginNames = {
  Батболд: 'batbold',
  Ганзориг: 'ganzorig',
  Энхбаяр: 'enkhbayar',
  Баярсайхан: 'bayarsaikhan',
  Мөнхжаргал: 'munkhjargal',
  Ганбаатар: 'ganbaatar',
};

/**
 * Анхдагч нууц үгийг хадгалах шинжүүдийг схемээс хамааран буцаана.
 */
async function makePasswordProperties() {
  if (!User.schema.path('password_digest')) {
    return { password: defaultPassword };
  }
  const { makePasswordEntry } = await import('./icsi301password.js');
  const { salt, hash } = await makePasswordEntry(defaultPassword);
  return { password_digest: hash, salt };
}

async function loadDatabase() {
  // Эхлээд цуглуулгуудад байгаа бүх зүйлийг устгана.
  await Promise.all([
    User.deleteMany({}),
    Photo.deleteMany({}),
    SchemaInfo.deleteMany({}),
  ]);

  // Хуучин өгөгдөл цэвэрлэгдсэний дараа схемд зарласан индексүүдийг (жишээ нь,
  // login_name-ийн unique индекс) үүсгэнэ.
  await User.createIndexes();

  // Хэрэглэгчдийг User цуглуулгад ачаална. MongoDB объект бүрт өөрөө _id
  // оноодог. Хуурамч модель өгөгдлийн _id-г MongoDB-гийн жинхэнэ _id-тай
  // холбосон хүснэгтийг (Map) хадгалж, дараа нь зураг, сэтгэгдэлд ашиглана.
  const userModels = icsi301models.userListModel();
  const fakeId2RealId = new Map();
  await Promise.all(
    userModels.map(async (user) => {
      const loginName = loginNames[user.last_name];
      const userObj = await User.create({
        first_name: user.first_name,
        last_name: user.last_name,
        location: user.location,
        description: user.description,
        occupation: user.occupation,
        login_name: loginName,
        ...(await makePasswordProperties()),
      });
      fakeId2RealId.set(user._id, userObj._id);
      console.log('Хэрэглэгч нэмлээ:', user.first_name + ' ' + user.last_name, 'нэвтрэх нэр:', loginName, 'ID:', userObj._id);
    })
  );

  // Бүх хэрэглэгчийг ачаалсны дараа зургуудыг нэмнэ. Зургийн user_id болон
  // сэтгэгдлийн user_id нь User объектын MongoDB-гийн оноосон _id байна.
  const photoModels = userModels.flatMap((user) => icsi301models.photoOfUserModel(user._id));
  await Promise.all(
    photoModels.map(async (photo) => {
      const comments = (photo.comments ?? []).map((comment) => {
        console.log(
          'Урт нь %d сэтгэгдлийг %s хэрэглэгчээс %s зурагт нэмлээ',
          comment.comment.length,
          fakeId2RealId.get(comment.user._id),
          photo.file_name
        );
        return {
          comment: comment.comment,
          date_time: comment.date_time,
          user_id: fakeId2RealId.get(comment.user._id),
        };
      });
      const photoObj = await Photo.create({
        file_name: photo.file_name,
        date_time: photo.date_time,
        user_id: fakeId2RealId.get(photo.user_id),
        comments,
      });
      console.log('Зураг нэмлээ:', photo.file_name, 'хэрэглэгчийн ID:', photoObj.user_id);
    })
  );

  // SchemaInfo объект үүсгэнэ.
  const schemaInfo = await SchemaInfo.create({ version: versionString });
  console.log('SchemaInfo объект үүслээ, хувилбар:', schemaInfo.version);
}

try {
  await mongoose.connect(mongoUrl);
  await loadDatabase();
} catch (err) {
  console.error('Өгөгдлийн санг ачаалахад алдаа гарлаа:', err);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
