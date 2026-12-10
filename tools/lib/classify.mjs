const rules=[
 ['芯片','电源芯片',/电源芯片|电源管理|稳压|降压|升压|LDO|buck|boost|AMS1117|LM2596|TPS62/i],
 ['芯片','单片机芯片',/微控制器|单片机|MCU|STM32|GD32|ESP32|ATmega|STC8/i],
 ['芯片','存储芯片',/存储芯片|EEPROM|FLASH存储|W25Q/i],
 ['芯片','其他芯片',/集成电路|芯片|integrated circuit/i],
 ['无源器件','电容',/电容|capacitor|^C0[468]0|CC0603|CL10[AB]/i],
 ['无源器件','电阻',/电阻|resistor|R0603|R0402/i],
 ['无源器件','电感',/电感|inductor/i],
 ['连接器','排针及接口',/连接器|排针|排母|connector|HDR-TH/i],
 ['分立器件','二极管及晶体管',/二极管|三极管|MOSFET|diode/i],
];
export function partCard(p){
 const terms=[p.subtype,p.name,p.purpose,p.description,p.tags,p.footprint,p.specifications?.Description,p.specifications?.['LCSC Part Name']].filter(Boolean).join(' ');
 const explicit=rules.find(r=>r[1]===p.subtype);
 const rule=explicit || rules.find(r=>r[2].test([p.name,p.footprint].join(' '))) || rules.find(r=>r[2].test(terms));
 const category=explicit?.[0] || p.category || rule?.[0] || '其他';
 const subtype=p.subtype || rule?.[1] || '未分类';
 const purpose=p.purpose || p.description || p.specifications?.Description || p.specifications?.['LCSC Part Name'] || (rule?rule[1]:'待补充');
 const price=p.price==null || p.price===''?'待询价':String(p.price);
 const amount=/^(?:¥|￥|CNY\s*)?(\d+(?:\.\d+)?)\s*(?:元(?:\/件)?|\/件)?$/i.exec(price.trim());
 const unit=amount?Number(amount[1]):null;
 const line='名称：'+(p.name||'待补充')+'｜立创编号：'+(p.code||'待补充')+'｜作用：'+purpose+'｜价格：'+(unit===null?price:unit+' 元/件');
 return {category,subtype,unit,line};
}
