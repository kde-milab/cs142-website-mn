/* Хичээлийн нийтлэг мэдээлэл — бүх лекцэд ашиглагдана.
   JSON биш JS файл байгаа шалтгаан: <script src> нь file:// (offline) дээр ч ажилладаг,
   харин fetch('course.json') нь file:// дээр браузерын CORS хоригоор ажилладаггүй.

   Лекцийн HTML дотор:
     <span data-course="instructor"></span>        → "Г.Амарсанаа"
     <span data-course="code"></span>              → "ICSI301"
     <span data-lecture="title"></span>            → <body data-lecture="16">-ийн гарчиг
*/
window.COURSE = {
  university: "Монгол Улсын Их Сургууль",
  universityShort: "МУИС",
  school: "Мэдээллийн технологи, электроникийн сургууль",
  code: "ICSI301",
  title: "Веб аппликейшн",
  semester: "2026 намар",
  instructor: "Г.Амарсанаа",
  credit: "Stanford CS142 (Mendel Rosenblum)-ийн лекцэд тулгуурлан монголчилсон",
  site: "../lectures.html",

  /* n — lectures.html дээрх дугаар; file — lectures/ хавтас доторх файлын нэр */
  lectures: [
    { n: 16, title: "Веб сервер", file: "web_servers.html" }
  ]
};
