import {crc32} from 'node:zlib';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
// Minimal synthetic stored ZIP, no access to the personal workbook.
export function fixture(count){
 const model='DEMO-LDO-X',code='C900000001';
 const local=[],central=[];let offset=0;
 const xml={'xl/workbook.xml':'<sheet name="物料总表" r:id="r1"/>','xl/_rels/workbook.xml.rels':'<Relationship Id="r1" Target="worksheets/sheet1.xml"/>','xl/worksheets/sheet1.xml':'<row><c r="C1"><v>名称型号</v></c><c r="E1"><v>立创编号</v></c><c r="H1"><v>数量</v></c><c r="J1"><v>状态</v></c></row><row><c r="A2"><v>1</v></c><c r="C2"><v>'+model+'</v></c><c r="E2"><v>'+code+'</v></c><c r="G2"><v>SOT-223</v></c><c r="H2"><v>'+count+'</v></c><c r="J2"><v>在库</v></c></row><row><c r="A3"><v>2</v></c><c r="C3"><v>DEMO-R</v></c><c r="E3"><v>C900000002</v></c><c r="H3"><v>100</v></c><c r="J3"><v>在库</v></c></row><row><c r="A4"><v>3</v></c><c r="C4"><v>DEMO-LDO-X</v></c><c r="E4"><v>待核</v></c><c r="H4"><v>0</v></c><c r="J4"><v>需购买</v></c></row>'};
 for(const [path,text] of Object.entries(xml)){
  const data=Buffer.from(text),name=Buffer.from(path),a=Buffer.alloc(30),b=Buffer.alloc(46);
  a.writeUInt32LE(0x04034b50);a.writeUInt32LE(crc32(data),14);a.writeUInt32LE(data.length,18);a.writeUInt32LE(data.length,22);a.writeUInt16LE(name.length,26);
  b.writeUInt32LE(0x02014b50);a.copy(b,6,4);b.writeUInt32LE(offset,42);
  local.push(a,name,data);central.push(b,name);offset+=30+name.length+data.length;
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(3,10);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,...central,end]);
}

export function sample(temp){
 const dir=join(temp,'元件库存');mkdirSync(dir);
 const path=join(dir,'库存数据.xlsx');
 writeFileSync(path,fixture(40));
 return path;
}
