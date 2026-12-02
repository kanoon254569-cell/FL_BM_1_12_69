import { isJumboReport } from './report-broken-bag';

//  กติกาแฝงแยกประเภทใบแจ้ง (ไม่มีช่องประเภทถุงจาก BE) -> ถ้าเทสนี้พัง ขั้นเปลี่ยนของกับ Warehouse จะรับถุงผิดประเภท
describe('isJumboReport', () => {
  it('แยกใบ Jumbo กับใบถุงเล็กจากน้ำหนักเฉลี่ยต่อถุง', () => {
    expect(isJumboReport([{ qty: 900, bag: 1 }])).toBe(true);                     //  Jumbo 1 ใบ
    expect(isJumboReport([{ qty: 900, bag: 1 }, { qty: 650, bag: 1 }])).toBe(true);
    expect(isJumboReport([{ qty: 900 * 10, bag: 10 }])).toBe(true);               //  Jumbo 1 แถว กรอก 10 ใบ (ส่ง kg x จำนวน)
    expect(isJumboReport([{ qty: 0, bag: 10 }])).toBe(false);                      //  ถุงเล็กวันนี้ (ส่ง 0)
    expect(isJumboReport([{ qty: 250, bag: 10 }])).toBe(false);                    //  ถุงเล็กถ้าวันหน้ามีเครื่องชั่ง (25 กก./ถุง)
    expect(isJumboReport([])).toBe(false);
  });
});
