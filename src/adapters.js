// 校园生活服务入口：直接启动官方 App 或打开官方页面，不再需要扫一扫。
export const lifeApps = {
  water: {
    name: "趣智校园",
    label: "饮水洗浴",
    pkg: "com.klcxkj.zqxy",
    ios: "https://apps.apple.com/cn/app/id1264484428",
    icon: "water",
    description: "饮水、洗浴设备与充值请在趣智校园内操作。",
  },
  wash: {
    name: "胖乖生活",
    label: "洗衣",
    pkg: "com.qiekj.user",
    ios: "https://apps.apple.com/cn/app/id1597902801",
    icon: "wash",
    description: "洗衣设备状态、启动和支付请在胖乖生活中操作。",
  },
  learn: {
    name: "学习通",
    label: "课堂签到",
    pkg: "com.chaoxing.mobile",
    url: "https://app.chaoxing.com/",
    icon: "learn",
    description: "课程活动与签到由学习通完成。",
  },
  bike: {
    name: "7MA 出行",
    label: "校园单车",
    pkg: "com.tencent.mm",
    url: "https://www.7mate.cn/",
    icon: "bike",
    description: "打开微信后，在微信内打开「7MA出行」小程序。",
  },
};

export const statuses = ["待取件", "运输中", "已签收"];

export function launchLifeApp(key) {
  const app = lifeApps[key];
  if (!app?.pkg) return false;
  try {
    return Boolean(window.Connect?.launch(app.pkg));
  } catch {
    return false;
  }
}

export function openAppMarket(pkg) {
  if (!pkg) return false;
  try {
    return Boolean(window.Connect?.openMarket?.(pkg));
  } catch {
    return false;
  }
}

/** 读取白名单内已安装的校园生活 App 包名集合（仅原生环境可用）。 */
export function installedLifePackages() {
  try {
    const raw = window.Connect?.installedApps?.() || "";
    return new Set(String(raw).split(/\s+/).filter(Boolean));
  } catch {
    return new Set();
  }
}

/** 从取件短信中提取包裹信息（仅用于本地手动识别）。 */
export function parseNotice(text) {
  let t = text.trim();
  let code =
    t.match(
      /(?:取件码|提货码|取货码|凭|提取码|验证码取件)[为是：:\s【「]*([a-zA-Z0-9]{1,10}(?:[-－]\d{1,10}){0,3})/i,
    )?.[1] ||
    t.match(/\b\d{1,3}-\d{1,4}-\d{1,6}\b/)?.[0] ||
    "";
  let num =
    t.match(/(?:单号|运单|包裹)[为：:\s]*([a-z0-9]{8,25})/i)?.[1] ||
    t.match(/\b(?:SF|JD|YT|ZTO|JT|EMS)\d{8,20}\b/i)?.[0] ||
    (/^[0-9]{10,20}$/.test(t) ? t : "");
  let carrier =
    t.match(
      /顺丰|中通|圆通|申通|韵达|极兔|邮政|京东|德邦|菜鸟|EMS|丰巢/i,
    )?.[0] || (/^SF/i.test(num) ? "顺丰" : "");
  let address =
    t.match(
      /(?:取件地址|地址|存放于|已送达|已放在|已存入|放在|送至|已到达|到达|已到|已放至|请到|请至|前往|到|至)[为：:\s]*([^，。！,;\n]{2,45}?)(?:领取|取件|取货|[，。！,;\n]|$)/,
    )?.[1] || "";
  if (!code)
    code =
      t.match(/(?:凭|取件码|提货码)[：:\s]*([0-9]{4,8})(?![0-9])/)?.[1] || "";
  let status =
    /已签收|已取件|本人签收/.test(t) && !code
      ? "已签收"
      : code || /待取件|请.*取件/.test(t)
        ? "待取件"
        : "运输中";
  const actual = t.match(
    /顺丰|中通|圆通|申通|韵达|极兔|邮政|京东|德邦|EMS/i,
  )?.[0];
  if (!address)
    address = t.match(/【([^】]+(?:驿站|快递柜|快递站))】/)?.[1] || "";
  return { carrier: actual || carrier, address, code, num, status };
}
