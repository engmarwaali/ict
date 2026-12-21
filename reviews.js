/* ==========================================================================
   reviews.js · بيانات الآراء ولوحة الأوائل
   Reviews + top-students data for Eng. Marwa Ali's ICT site.
   index.html reads this file. Nothing else needs to change.

   ── إزاي تضيفي رأي · how to add a review ────────────────────────────────
   AR: انسخي سطر المثال اللي تحت، شيل علامة // من أوله، واكتبي الاسم والكلام.
       الصور: اعملي فولدر اسمه reviews جنب index.html، حطي فيه السكرين شوت،
       وبعدها اكتبي اسم الملف في img زي "reviews/1.jpg". لو مفيش صورة سيبي "".
       role: "student" للطالب، "parent" لولي الأمر.
   EN: Copy the example line below, delete the // at its start, and fill in the
       name and the words. Screenshots: make a folder called "reviews" next to
       index.html, drop the image in it, then write its name in img, like
       "reviews/1.jpg". Leave img as "" when there is no picture.
       role: "student" or "parent".

   ── لوحة الأوائل · top students ────────────────────────────────────────
   AR: نفس الطريقة. سطر لكل طالب: الاسم، الصف، الدرجة، وسطر صغير اختياري.
       اكتبي الدرجة رقمين وبينهم شرطة زي "18 / 20" (أرقام إنجليزي أسهل في القراءة).
   EN: Same idea, one line per student: name, grade, score, optional note.
       Write the score as two numbers with a slash, like "18 / 20".
       Add shield: true to a student who earned the achievement shield, and the
       small shield emblem appears next to their name on the board.
   AR: عشان يظهر درع صغير جنب اسم الطالب، اكتبي shield: true في سطره.
   ========================================================================== */

window.MARWA_REVIEWS = [
  /* مثال · example — امسحي // من أول السطر ده عشان يظهر على الموقع:
  { name: "منى محمود", role: "parent", grade: "الصف الرابع الابتدائي", text: "بنتي بقت تفتح التطبيق لوحدها قبل الحصة، والفرق باين في درجاتها.", img: "reviews/mona.jpg" },
  */
];

window.MARWA_TOP_STUDENTS = [
  /* مثال · example — امسحي // من أول السطر ده عشان يظهر:
  { name: "يوسف أحمد", grade: "Grade 9 · الصف التاسع", score: "18 / 20", note: "خلّص امتحان الترم" },
  */
  { name: "مازن محمد", grade: "Grade 4 · الصف الرابع الابتدائي", score: "20 / 20", note: "", shield: true },
  { name: "سيف أحمد", grade: "Grade 4 · الصف الرابع الابتدائي", score: "20 / 20", note: "", shield: true }
];
