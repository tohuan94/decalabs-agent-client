import fs from "fs";
import path from "path";
import { ProxyAgent, fetch as undiciFetch } from "undici";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { toClientEvmSigner } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";

// Helper: Đọc các dòng từ file text, bỏ qua dòng trống và comment
function readLines(filename) {
  const filePath = path.resolve(filename);
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, "utf-8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));
}

// Helper: Chuẩn hóa proxy về dạng URL chuẩn
function parseProxy(proxyStr) {
  if (!proxyStr || typeof proxyStr !== "string") return null;
  const trimmed = proxyStr.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("socks5://")) {
    return trimmed;
  }

  const parts = trimmed.split(":");
  if (parts.length === 4) {
    // Định dạng phổ biến: ip:port:user:pass
    const [ip, port, user, pass] = parts;
    return `http://${user}:${pass}@${ip}:${port}`;
  } else if (parts.length === 2) {
    // ip:port
    return `http://${parts[0]}:${parts[1]}`;
  }
  return `http://${trimmed}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Kiểm tra IP của Proxy trước khi chạy
async function verifyProxyIp(dispatcher) {
  try {
    const res = await undiciFetch("https://api.ipify.org?format=json", {
      dispatcher,
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const data = await res.json();
      return data.ip;
    }
  } catch (e) {
    return null;
  }
  return null;
}

async function processAccount(acc, index, total) {
  console.log(`\n========================================================`);
  console.log(`[${index + 1}/${total}] 👤 ĐANG XỬ LÝ: ${acc.name}`);
  console.log(`========================================================`);

  const { deca_api_key, wallet_key, proxy } = acc;

  if (!deca_api_key) {
    return { name: acc.name, status: "FAILED", error: "Thiếu DECA API Key" };
  }
  if (!wallet_key) {
    return { name: acc.name, status: "FAILED", error: "Thiếu Private Key ví" };
  }

  // 1. Cấu hình Proxy
  let dispatcher = undefined;
  const proxyUrl = parseProxy(proxy);

  if (proxyUrl) {
    try {
      dispatcher = new ProxyAgent(proxyUrl);
      console.log(`🌐 Đang kiểm tra kết nối Proxy: ${proxy}`);
      const publicIp = await verifyProxyIp(dispatcher);
      if (!publicIp) {
        console.error(`❌ Proxy không hoạt động hoặc timeout!`);
        return { name: acc.name, status: "FAILED", error: "Proxy không kết nối được" };
      }
      console.log(`✅ Proxy kết nối thành công! IP public: ${publicIp}`);
    } catch (e) {
      console.error(`❌ Lỗi khởi tạo proxy:`, e.message);
      return { name: acc.name, status: "FAILED", error: `Lỗi Proxy: ${e.message}` };
    }
  } else {
    console.log(`⚠️ Nick này không dùng proxy (chạy qua IP trực tiếp của máy)`);
  }

  // 2. Cấu hình ví Signer
  const formattedKey = wallet_key.startsWith("0x") ? wallet_key : `0x${wallet_key}`;
  let account;
  try {
    account = privateKeyToAccount(formattedKey);
  } catch (e) {
    return { name: acc.name, status: "FAILED", error: `Private Key lỗi: ${e.message}` };
  }

  console.log(`🔑 Ví thực hiện: ${account.address}`);
  const signer = toClientEvmSigner(account);

  const x402 = new x402HTTPClient(
    x402Client.fromConfig({
      schemes: [{ network: "eip155:84532", client: new ExactEvmScheme(signer) }],
      spendControls: { maxAmountPerPayment: "$2029" },
      policies: [
        (v, reqs) =>
          reqs.filter((r) => r.payTo.toLowerCase() === "0x7fb30ed8d7a7b45ee7b98903d94d87d1b9c3dad2"),
      ],
    })
  );

  // 3. Lấy báo giá quote_id
  console.log(`📡 Đang gọi POST /api/agent/quote...`);
  let quoteId;
  try {
    const quoteRes = await undiciFetch("https://app.decalabs.ai/api/agent/quote", {
      dispatcher,
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${deca_api_key}`,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0.0.0",
      },
      body: JSON.stringify({
        idea: {
          name: `Agent Test ${Date.now()}`,
          pitch: "Autonomous AI-agent validating real software demand for consumer niche applications.",
        },
        markets: ["US"],
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!quoteRes.ok) {
      const errBody = await quoteRes.text();
      return { name: acc.name, status: "FAILED", error: `Lỗi Quote (${quoteRes.status}): ${errBody}` };
    }
    const qData = await quoteRes.json();
    quoteId = qData.quote_id;
    console.log(`✅ Lấy Quote thành công! Quote ID: ${quoteId}`);
  } catch (e) {
    return { name: acc.name, status: "FAILED", error: `Gọi API Quote lỗi: ${e.message}` };
  }

  // 4. Mở test với sandbox: true
  console.log(`💳 Khởi tạo test với sandbox: true...`);
  const testsUrl = "https://app.decalabs.ai/api/agent/tests";
  const testPayload = JSON.stringify({
    quote_id: quoteId,
    option: "signal",
    sandbox: true,
    idempotency_key: crypto.randomUUID(),
  });

  let ask;
  try {
    ask = await undiciFetch(testsUrl, {
      dispatcher,
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${deca_api_key}`,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0.0.0",
      },
      body: testPayload,
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    return { name: acc.name, status: "FAILED", error: `Gọi API Tests lỗi: ${e.message}` };
  }

  if (ask.status !== 402) {
    const txt = await ask.text();
    return { name: acc.name, status: "FAILED", error: `Dự kiến 402 nhưng nhận ${ask.status}: ${txt}` };
  }

  console.log(`⚡ Đã nhận thử thách 402 Payment Required!`);
  const challenge = await ask.json();

  // 5. Ký giao dịch thanh toán 1 test USDC
  console.log(`✍️ Đang ký thanh toán 1 test USDC Base Sepolia...`);
  let payment;
  try {
    const required = x402.getPaymentRequiredResponse((h) => ask.headers.get(h), challenge);
    payment = await x402.createPaymentPayload(required);
  } catch (e) {
    return { name: acc.name, status: "FAILED", error: `Lỗi ký thanh toán: ${e.message}` };
  }

  // 6. Gửi lại request kèm chữ ký
  console.log(`🚀 Đang gửi chữ ký thanh toán lên DECA...`);
  try {
    const paid = await undiciFetch(testsUrl, {
      dispatcher,
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${deca_api_key}`,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0.0.0",
        ...x402.encodePaymentSignatureHeader(payment),
      },
      body: testPayload,
      signal: AbortSignal.timeout(25000),
    });

    if (paid.status === 201 || paid.status === 200) {
      const resData = await paid.json();
      const testId = resData.test?.id || resData.id;
      console.log(`🎉 THÀNH CÔNG RỰC RỠ! Test ID: ${testId}`);
      return { name: acc.name, status: "SUCCESS", testId };
    } else {
      const errTxt = await paid.text();
      return { name: acc.name, status: "FAILED", error: `Thanh toán thất bại (${paid.status}): ${errTxt}` };
    }
  } catch (e) {
    return { name: acc.name, status: "FAILED", error: `Gửi thanh toán lỗi: ${e.message}` };
  }
}

async function loadAccounts() {
  const keys = readLines("keys.txt");
  const wallets = readLines("wallets.txt");
  const proxies = readLines("proxies.txt");

  if (keys.length > 0 || wallets.length > 0) {
    const total = Math.max(keys.length, wallets.length);
    if (keys.length !== wallets.length) {
      console.warn(
        `⚠️ Cảnh báo: Số lượng Key trong keys.txt (${keys.length}) và Ví trong wallets.txt (${wallets.length}) không bằng nhau!`
      );
    }
    const accounts = [];
    for (let i = 0; i < total; i++) {
      accounts.push({
        name: `Dòng ${i + 1}`,
        deca_api_key: keys[i] || "",
        wallet_key: wallets[i] || "",
        proxy: proxies[i] || "",
      });
    }
    return accounts;
  }

  // Fallback: nếu các file txt rỗng thì thử đọc accounts.json
  const accountsJsonPath = path.resolve("accounts.json");
  if (fs.existsSync(accountsJsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(accountsJsonPath, "utf-8"));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (e) {}
  }

  return [];
}

async function main() {
  console.log("🔍 Đang tải dữ liệu từ keys.txt, wallets.txt, proxies.txt...");
  const accounts = await loadAccounts();

  if (accounts.length === 0) {
    console.error("❌ Chưa có dữ liệu tài khoản nào!");
    console.log("👉 Hãy mở và dán dữ liệu vào 3 file:");
    console.log("   1. keys.txt    (Chứa DECA API Key, mỗi dòng 1 key)");
    console.log("   2. wallets.txt (Chứa Private Key ví, mỗi dòng 1 key)");
    console.log("   3. proxies.txt (Chứa Proxy tương ứng theo dòng, không bắt buộc)");
    return;
  }

  console.log(`📋 Đã nhận diện được ${accounts.length} tài khoản ghép cặp theo dòng.`);

  const summary = [];

  for (let i = 0; i < accounts.length; i++) {
    const res = await processAccount(accounts[i], i, accounts.length);
    summary.push(res);

    if (i < accounts.length - 1) {
      const delay = Math.floor(Math.random() * 7000) + 5000;
      console.log(`⏳ Nghỉ ${(delay / 1000).toFixed(1)} giây trước khi xử lý nick tiếp theo...`);
      await sleep(delay);
    }
  }

  console.log("\n========================================================");
  console.log("📊 BÁO CÁO TỔNG KẾT TOÀN BỘ DANH SÁCH:");
  console.log("========================================================");
  console.table(summary);
}

main().catch(console.error);
