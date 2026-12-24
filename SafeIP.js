// SafeIP Lite V1.1.1
// 优化结果展示：结构化、中文化、精简重复信息。
// 手动触发；无后台任务、无 MITM、无服务端。
// 数据源：ipapi.is + AbuseIPDB + Net.Coffee

(function () {
  var startedAt = Date.now();
  var finished = false;
  var nodeName = "";
  var ipInfoText = "";

  function done(title, content) {
    if (finished) return;
    finished = true;
    $done({ title: title, content: content });
  }

  function request(url, headers, node, label, timeout) {
    return new Promise(function (resolve, reject) {
      $httpClient.get({
        url: url,
        headers: headers || { "Accept": "application/json" },
        node: node,
        timeout: timeout || 5000
      }, function (error, response, body) {
        if (error) {
          reject(new Error(label + "：网络请求失败/超时"));
          return;
        }

        var status = response && Number(response.status);

        if (status !== 200) {
          var reason = status === 429 ? "请求频率/免费额度受限" :
                       status === 401 || status === 403 ? "密钥无效或权限不足" :
                       status === 402 ? "当前套餐不支持该查询参数" :
                       "HTTP " + (status || "未知");

          reject(new Error(label + "：" + reason));
          return;
        }

        if (typeof body !== "string" || !body.trim()) {
          reject(new Error(label + "：返回空内容"));
          return;
        }

        try {
          var data = JSON.parse(body);

          if (!data || typeof data !== "object" || data.error || data.errors) {
            reject(new Error(label + "：接口返回错误"));
            return;
          }

          resolve(data);
        } catch (e) {
          reject(new Error(label + "：JSON 解析失败"));
        }
      });
    });
  }

  function mark(value) {
    if (value === true) return "命中";
    if (value === false) return "未发现";
    return "未知";
  }

  function grade(score) {
    if (score >= 95) return "🟢 S · 极佳";
    if (score >= 90) return "🟢 A · 优秀";
    if (score >= 80) return "🔵 B · 良好";
    if (score >= 60) return "🟡 C · 一般";
    return "🔴 D · 高风险";
  }

  function getNodeName() {
    var env = (typeof $environment !== "undefined" && $environment) || {};
    var params = env.params || {};
    var info = params.nodeInfo;

    if (typeof params.node === "string" && params.node) {
      return params.node;
    }

    if (typeof info === "string" && info) {
      return info;
    }

    if (info && typeof info === "object") {
      return info.name || info.nodeName || info.remark || "";
    }

    return "";
  }

  async function main() {
    try {
      var args = (typeof $argument !== "undefined" && $argument) || {};
      var ipapiKey = String(args.ipapiKey || "").trim();
      var abuseKey = String(args.abuseKey || "").trim();

      if (!ipapiKey || !abuseKey) {
        throw new Error("请先在 SafeIP 插件设置中填写 ipapi.is 和 AbuseIPDB 的 API Key。");
      }

      nodeName = getNodeName();

      if (!nodeName) {
        throw new Error("未取得当前节点名称。请从具体节点的长按菜单运行本插件。");
      }

      // 通过当前节点查询实际出口 IP
      var ipData = await request(
        "https://api.ipapi.is/",
        {
          "Authorization": "Bearer " + ipapiKey,
          "Accept": "application/json"
        },
        nodeName,
        "ipapi.is",
        5000
      );

      var ip = String(ipData.ip || "").trim();

      if (!ip || !/^[0-9a-f:.]+$/i.test(ip)) {
        throw new Error("ipapi.is 未返回有效的公网 IP。");
      }

      var location = ipData.location || {};
      var asn = ipData.asn || {};
      var company = ipData.company || {};

      var companyName = typeof company === "string" ?
        company : (company.name || "");

      var network = companyName || asn.org || asn.name || "未知";

      // 常见国家及城市中文化
      var countryNames = {
        "United States": "美国",
        "United Kingdom": "英国",
        "Germany": "德国",
        "Japan": "日本",
        "Singapore": "新加坡",
        "Australia": "澳大利亚",
        "Hong Kong": "香港",
        "China": "中国",
        "Canada": "加拿大",
        "France": "法国"
      };

      var cityNames = {
        "Los Angeles": "洛杉矶",
        "San Jose": "圣何塞",
        "San Francisco": "旧金山",
        "Seattle": "西雅图",
        "New York": "纽约",
        "Phoenix": "凤凰城",
        "Tokyo": "东京",
        "Osaka": "大阪",
        "Singapore": "新加坡",
        "Hong Kong": "香港",
        "Frankfurt": "法兰克福",
        "Frankfurt am Main": "法兰克福",
        "Sydney": "悉尼",
        "London": "伦敦",
        "Paris": "巴黎"
      };

      var region = [
        countryNames[location.country] || location.country,
        cityNames[location.city] || location.city
      ].filter(Boolean).join(" · ");

      var ipType =
        ipData.is_datacenter === true ? "机房 IP（不扣分）" :
        ipData.is_mobile === true ? "移动网络" :
        "其他/未知";

      ipInfoText = [
        "节点：" + nodeName,
        "出口 IP：" + ip,
        "归属地：" + (region || "未知"),
        "网络：" + network,
        "类型：" + ipType,
        "VPN：" + mark(ipData.is_vpn),
        "代理：" + mark(ipData.is_proxy),
        "Tor：" + mark(ipData.is_tor),
        "滥用：" + mark(ipData.is_abuser)
      ].join("\n");

      var flagsComplete =
        typeof ipData.is_vpn === "boolean" &&
        typeof ipData.is_proxy === "boolean" &&
        typeof ipData.is_tor === "boolean" &&
        typeof ipData.is_abuser === "boolean";

      if (!flagsComplete) {
        throw new Error("ipapi.is 风险字段不完整，无法生成正式评分。");
      }

      // AbuseIPDB 与 Net.Coffee 并行查询
      var abuseURL =
        "https://api.abuseipdb.com/api/v2/check?ipAddress=" +
        encodeURIComponent(ip) + "&maxAgeInDays=30";

      var coffeeURL =
        "https://ipnet.coffee/api/v1/ip/" +
        encodeURIComponent(ip) + "?scenarios=claude&locale=zh";

      var results = await Promise.all([
        request(abuseURL, {
          "Key": abuseKey,
          "Accept": "application/json"
        }, nodeName, "AbuseIPDB", 5000).then(function (data) {
          return { data: data, error: null };
        }).catch(function (error) {
          return { data: null, error: error };
        }),

        request(coffeeURL, {
          "Accept": "application/json"
        }, nodeName, "Net.Coffee", 5000).then(function (data) {
          return { data: data, error: null };
        }).catch(function (error) {
          return { data: null, error: error };
        })
      ]);

      var abuseResult = results[0];
      var coffeeResult = results[1];

      if (abuseResult.error) {
        throw abuseResult.error;
      }

      var abuseResponse = abuseResult.data;
      var coffee = coffeeResult.data || {};
      var abuseData = abuseResponse.data || {};
      var abuseScore = abuseData.abuseConfidenceScore;

      if (
        typeof abuseScore !== "number" ||
        abuseScore < 0 ||
        abuseScore > 100 ||
        abuseData.isPublic !== true
      ) {
        throw new Error("AbuseIPDB 返回数据不完整，无法生成正式评分。");
      }

      // 本地评分算法：保持 V1.1.0 不变
      // 机房属性不扣分
      // VPN / Proxy / Tor 取最高扣分
      var proxyPenalty = Math.max(
        ipData.is_vpn ? 5 : 0,
        ipData.is_proxy ? 15 : 0,
        ipData.is_tor ? 40 : 0
      );

      // 滥用风险取较高值，避免重复扣分
      var abusePenalty = Math.max(
        ipData.is_abuser ? 20 : 0,
        Math.round(abuseScore * 0.4)
      );

      var score = Math.max(
        0,
        100 - proxyPenalty - abusePenalty
      );

      // Net.Coffee 独立交叉验证
      // 不参与本地评分
      var coffeeScore =
        typeof coffee.score === "number" ? coffee.score : null;

      var coffeeComplete = coffee.data_complete === true;
      var coffeeDegraded = coffee.degraded === true;

      var claude =
        (coffee.scenarios && coffee.scenarios.claude) || {};

      var coffeeVerdict = claude.verdict || "未知";

      var coffeeReasons =
        Array.isArray(claude.reasons) ? claude.reasons : [];

      var delta =
        coffeeScore === null ? null : Math.abs(score - coffeeScore);

      // 交叉验证展示
      var crossText = coffeeResult.error ?
        "Net.Coffee：交叉验证暂不可用（" +
        coffeeResult.error.message + "）" :
        "Net.Coffee：" +
        (coffeeScore === null ? "未提供评分" : coffeeScore + "/100");

      if (!coffeeResult.error && coffeeScore !== null) {
        crossText += coffeeComplete ?
          "（数据完整）" : "（数据不完整）";
      }

      if (coffeeDegraded) {
        crossText += "\n⚠️ 降级：未完成实时黑名单检测";
      }

      if (!coffeeResult.error) {
        crossText += "\nClaude：" +
          String(coffeeVerdict).toUpperCase();

        if (coffeeReasons.length) {
          crossText += " · " + coffeeReasons.join(", ");
        }
      }

      if (delta !== null) {
        crossText += "\n评分差：" + delta + " 分" +
          (delta > 15 ?
            " · ⚠️ 差异较大，建议人工复核" :
            " · 基本一致");
      }

      // ==============================
      // V1.1.1 结构化结果展示
      // ==============================

      var dataStatus = coffeeResult.error ?
        "交叉验证失败" :
        coffeeComplete && !coffeeDegraded && coffeeScore !== null ?
        "数据完整" :
        "交叉验证不完整";

      var elapsed =
        ((Date.now() - startedAt) / 1000).toFixed(1);

      var title = score + " 分 · " + grade(score);

      var content = [
        score >= 80 ?
          "✓ 已达高分门槛（≥80）" :
          "⚠ 未达高分门槛（≥80）",

        "",
        "【01 节点信息】",
        nodeName,
        "出口 IP：" + ip,
        "归属地：" + (region || "未知"),
        "网络：" + network,
        "类型：" + ipType,

        "",
        "【02 风险检测】",
        "VPN：" + mark(ipData.is_vpn) +
          " ｜ 代理：" + mark(ipData.is_proxy),

        "Tor：" + mark(ipData.is_tor) +
          " ｜ 滥用：" + mark(ipData.is_abuser),

        "AbuseIPDB：" + abuseScore + "/100（近30天）",

        "扣分：" + (proxyPenalty + abusePenalty) +
          "（代理 " + proxyPenalty +
          " / 滥用 " + abusePenalty + "）",

        "",
        "【03 交叉验证】",
        crossText,

        "",
        "耗时 " + elapsed + " 秒 ｜ " + dataStatus,
        "评分仅供参考，非平台官方风控结论。"

      ].join("\n");

      done(title, content);

    } catch (error) {
      var message = error && error.message ?
        error.message : String(error);

      done(
        "⚠️ SafeIP 检测未完成",
        (ipInfoText ? ipInfoText + "\n\n" : "") +
        message + "\n\n本次不生成正式评分。"
      );
    }
  }

  main();
})();
