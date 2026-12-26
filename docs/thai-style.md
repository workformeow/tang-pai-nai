# Thai style guide

How Thai is written in Tang Pai Nai: the app, its e-mails, the mock-ups, and an AI assistant's
replies to the owner. Read it before adding or changing Thai text. This is the only place for the
Thai rules and the glossary; English text and what stays English are in
[`web/DESIGN.md`](../web/DESIGN.md) §11. The explanations are in English like the other docs, the
examples in Thai.

## Tone

| Where                | Tone                                                   | Example                             |
| -------------------- | ------------------------------------------------------ | ----------------------------------- |
| The app, mock-ups    | Formal but easy. No ending particles (นะ, เลย, ครับ/ค่ะ) | `การลบนี้ย้อนกลับไม่ได้`                  |
| E-mails, SMS         | The same, a little more formal: โปรด is fine           | `รหัสหมดอายุใน 10 นาที และใช้ได้ครั้งเดียว` |
| Replies to the owner | Like a colleague, with ครับ                             | `ลบแล้วกู้คืนไม่ได้นะครับ`                 |

The user may be anyone in the family, so standard written Thai in short sentences: neither
colloquial (ใช่ไหม, เลิกทำไม่ได้, เอา…ออก, ติ๊ก) nor official (ระบบได้ทำการบันทึกข้อมูลเรียบร้อยแล้ว).

**Please is โปรด, never กรุณา** (owner, 2026-12), and only in e-mails and on the page shown before the
app has loaded (`web/src/index.html`). Inside the app say it directly (`กรอกชื่อกระเป๋า`,
`ลองใหม่อีกครั้ง`): these lines are short and seen often.

## Rules

1. **Think in Thai.** Don't translate the English line; write what a Thai person would say there.
2. **Leave out pronouns** (คุณ, ของคุณ, เรา, มัน) when the meaning is clear without them. When one is
   needed the user is คุณ, never ท่าน.
3. **Prefer the active voice.** ถูก… only when something was done to the user or their data by
   someone or something else (`รายการนี้ถูกแก้ไขจากอุปกรณ์อื่น`); never ได้รับการ….
4. **Use the plain verb**: no ทำการ, no ดำเนินการ before another verb, no สามารถ where …ได้ is enough.
5. **Don't stack การ… and ความ….** Turn them back into verbs.
6. **Few connecting words**: not อย่างไรก็ตาม, นอกจากนี้ or ยิ่งไปกว่านั้น. Use แต่, ส่วน, or a new
   sentence.
7. **Short sentences**, one idea each. Longer than two lines on a phone: cut it. Explain only what
   the user needs at that point.
8. **Loanwords people really use, in Thai letters** (ลิงก์, อัปเดต, อีเมล, แท็ก, อีเวนต์). What stays in
   English is listed in DESIGN.md §11 (sync, PIN, OTP, …).
9. **Say what happens, not the system's word for it**: a row is _added to_ an event (เพิ่มเข้า), not
   ผูก.
10. **Use the right classifier**: ใบ (wallets), รายการ (transactions, categories), เครื่อง (devices),
    งวด (instalments), คน (people).

| Avoid                            | Write                            | Rule |
| -------------------------------- | -------------------------------- | ---- |
| `คุณสามารถกดปุ่มนี้เพื่อบันทึกข้อมูลของคุณ`  | `แตะ “บันทึก”`                     | 1, 2 |
| `ธุรกรรมของคุณได้รับการบันทึกแล้ว`      | `บันทึกธุรกรรมแล้ว`                  | 2, 3 |
| `ยังไม่ได้ติดตั้ง สามารถติดตั้งภายหลังได้`  | `ยังไม่ได้ติดตั้ง ติดตั้งภายหลังได้`        | 4    |
| `ทำการเปลี่ยนแปลงการตั้งค่าของสมุด`    | `เปลี่ยนการตั้งค่าสมุด`                | 4, 5 |
| `ธุรกรรมจะยังอยู่ แค่ไม่ผูกกับอีเวนต์นี้แล้ว` | `ธุรกรรมจะยังอยู่ แค่ไม่อยู่ในอีเวนต์นี้แล้ว` | 9    |

## Kinds of text

The same wording each time.

| Kind            | Shape                                            | Example                                                          |
| --------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| Title, menu     | Noun phrase                                      | `รายการซ้ำ`                                                       |
| Button          | Verb, with its object when it isn't obvious      | `บันทึก`, `เพิ่มกระเป๋า`                                              |
| Form error      | `กรอก…`, never ใส่, no โปรด                       | `กรอกชื่อกระเป๋า`                                                   |
| Name taken      | `ชื่อซ้ำกับ…อื่น`                                      | `ชื่อซ้ำกับหมวดหมู่อื่น`                                                 |
| Tap             | `แตะ` (`กดค้าง` = long press) + the button's name | `แตะ “ส่งรหัสอีกครั้ง”`                                               |
| Success         | What was done + `แล้ว`                            | `ลบธุรกรรมแล้ว`                                                    |
| Failure         | What failed + `ไม่สำเร็จ`, then what to do         | `ส่งรหัสไม่สำเร็จ ลองใหม่อีกครั้ง`                                       |
| Not allowed     | `…ไม่ได้` + why (`เพราะ…`), then the way out       | `นำกลับมาไม่ได้ เพราะชื่อซ้ำกับกระเป๋าที่ใช้อยู่ เปลี่ยนชื่อก่อน`                  |
| Online only     | `ต้องออนไลน์ก่อนจึงจะ…ได้`                            | `ต้องออนไลน์ก่อนจึงจะแก้ไขสมุดได้`                                      |
| Empty list      | `ยังไม่มี…`; a thing that is gone, `ไม่พบ…`          | `ยังไม่มีอีเวนต์`, `ไม่พบอีเวนต์นี้`                                       |
| Confirm         | `…หรือไม่`, never ใช่ไหม or a bare “?”              | `ลบหมวดหมู่ “ค่าอาหาร” หรือไม่`                                       |
| Can't be undone | `การ…นี้ย้อนกลับไม่ได้`, then what else it does        | `การลบนี้ย้อนกลับไม่ได้ และกระเป๋านี้จะถูกลบออกจากอุปกรณ์อื่นของคุณด้วยหลัง sync` |

Edit is `แก้ไข`. Names and button labels go in curly quotes “…”. No full stop at the end; a space
between sentences.

## Glossary

One word per thing, everywhere (root [`CLAUDE.md`](../CLAUDE.md) → Naming for the code side). A
feature's own words are in its doc (Web screens → Glossary). A new shared word goes in this table
when it first appears.

| Concept          | Thai                              | English                   | Note                                         |
| ---------------- | --------------------------------- | ------------------------- | -------------------------------------------- |
| Transaction      | ธุรกรรม                            | Transaction               |                                              |
| Book             | สมุด                               | Book                      | A separate area of money (code: book)        |
| Profile          | โปรไฟล์                            | Profile                   | The user: name, email (code: user)           |
| Wallet           | กระเป๋า                            | Wallet                    | Not กระเป๋าเงิน (only in icon names)           |
| Category         | หมวดหมู่                            | Category                  |                                              |
| Hide / show      | ซ่อน / แสดง                        | Hide / Show               | A category, off in every wallet              |
| Not used         | ไม่ใช้                              | Off / Not used            | A category off in one wallet only            |
| Archive          | เก็บถาวร / เลิกเก็บถาวร              | Archive / Unarchive       | A wallet only; still counted in the total    |
| Sub-category     | หมวดหมู่ย่อย / หมวดหมู่หลัก (parent)    | Sub-category              | "Parent category" in English                 |
| Income / expense | รายรับ / รายจ่าย                    | Income / Expense          |                                              |
| Balance          | คงเหลือ (summary), ยอดเงิน (wallet) | Balance                   |                                              |
| Transfer         | โอนเงิน                            | Transfer                  |                                              |
| Budget           | งบประมาณ                          | Budget                    | Backlog                                      |
| Start / end bal. | ยอดเริ่มต้น / ยอดสุดท้าย               | Starting / Ending balance | A period's two ends (not ต้นงวด), sr-only     |
| Report           | รายงาน                            | Report                    |                                              |
| Recurring        | รายการซ้ำ / ทำซ้ำ (the form's row)  | Recurring / Repeat        | ถึงกำหนด / Due, ข้าม / Skip                    |
| Event            | อีเวนต์                             | Event                     | Not ทริป (a trip is one kind of event)        |
| Tag              | แท็ก / เพิ่มแท็ก                      | Tag / Add tag             | Not Tag in Thai text, not สร้างแท็กใหม่         |
| Device           | อุปกรณ์                             | Device                    | Counted with เครื่อง: "อุปกรณ์อื่น 3 เครื่อง"        |
| Mobile number    | เบอร์มือถือ                          | Mobile number             | Not เบอร์โทร                                  |
| Settings tab     | ตั้งค่า (the account tab)            | Settings                  | Not โปรไฟล์ (the user) nor บัญชี (a bank)       |
| Online / offline | ออนไลน์ / ออฟไลน์                   | Online / Offline          |                                              |
| Sync             | sync                              | Sync                      | Stays English in Thai: "รอ sync", "sync แล้ว" |
| Undo             | เลิกทำ                             | Undo                      |                                              |
| Theme / mode     | ธีม / โหมดสี                        | Theme / Mode              | Theme names themselves stay English          |
| Style            | สไตล์                              | Style                     | Classic / Liquid Glass stay English          |
