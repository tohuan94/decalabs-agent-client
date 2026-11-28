import "dotenv/config";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { toClientEvmSigner } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";

const DECA_API_KEY = process.env.DECA_API_KEY;
const WALLET_KEY = process.env.WALLET_KEY;

if (!DECA_API_KEY || DECA_API_KEY.includes("your_deca_api_key")) {
  console.error("❌ Lỗi: Bạn chưa điền DECA_API_KEY vào file .env!");
  console.error("👉 Vào https://app.decalabs.ai/developers để lấy key.");
  process.exit(1);
}

if (!WALLET_KEY || WALLET_KEY.includes("your_private_key")) {
  console.error("❌ Lỗi: Bạn chưa điền WALLET_KEY vào file .env!");
  console.error("👉 Dùng Private Key của ví phụ Metamask (đã có 1 test USDC Base Sepolia từ faucet.circle.com).");
  process.exit(1);
}

async function run() {
  console.log("🚀 Bắt đầu luồng kiểm thử Sandbox Demand Test...");

  // 1. Cấu hình ví ký thanh toán x402
  const formattedKey = WALLET_KEY.startsWith("0x") ? WALLET_KEY : `0x${WALLET_KEY}`;
  const account = privateKeyToAccount(formattedKey);
  const signer = toClientEvmSigner(account);
  console.log(`🔑 Ví thực hiện: ${account.address}`);

  const client = new x402HTTPClient(
    x402Client.fromConfig({
      schemes: [{ network: "eip155:84532", client: new ExactEvmScheme(signer) }], // Base Sepolia
      spendControls: { maxAmountPerPayment: "$2029" },
      policies: [
        (v, reqs) =>
          reqs.filter(
            (r) => r.payTo.toLowerCase() === "0x7fb30ed8d7a7b45ee7b98903d94d87d1b9c3dad2"
          ),
      ],
    })
  );

  // 2. Lấy Quote (Báo giá ý tưởng)
  console.log("📡 Đang gửi yêu cầu lấy báo giá ý tưởng (POST /api/agent/quote)...");
  const quoteRes = await fetch("https://app.decalabs.ai/api/agent/quote", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${DECA_API_KEY}`,
    },
    body: JSON.stringify({
      idea: {
        name: "AI Agent Assistant",
        pitch: "An automated AI agent testing software demand directly on Base ecosystem.",
      },
      markets: ["US"],
    }),
  });

  if (!quoteRes.ok) {
    const err = await quoteRes.text();
    console.error(`❌ Lỗi khi lấy quote (Status ${quoteRes.status}):`, err);
    return;
  }

  const quoteData = await quoteRes.json();
  const quoteId = quoteData.quote_id;
  console.log(`✅ Lấy Quote thành công! Quote ID: ${quoteId}`);

  // 3. Yêu cầu tạo Sandbox Test (kích hoạt phản hồi 402 Payment Required)
  console.log("💳 Đang kích hoạt thử nghiệm Sandbox với sandbox: true (POST /api/agent/tests)...");
  const url = "https://app.decalabs.ai/api/agent/tests";
  const body = JSON.stringify({
    quote_id: quoteId,
    option: "signal",
    sandbox: true,
    idempotency_key: crypto.randomUUID(),
  });

  const ask = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${DECA_API_KEY}`,
    },
    body,
  });

  if (ask.status !== 402) {
    const text = await ask.text();
    console.error(`⚠️ Dự kiến nhận mã 402 nhưng nhận được ${ask.status}:`, text);
    return;
  }

  console.log("⚡ Nhận yêu cầu thanh toán x402 (Mã 402 Payment Required)...");
  const challenge = await ask.json();

  // 4. Ký giao dịch thanh toán 1 test USDC
  console.log("✍️ Đang ký thanh toán 1 test USDC Base Sepolia...");
  const required = client.getPaymentRequiredResponse((h) => ask.headers.get(h), challenge);
  const payment = await client.createPaymentPayload(required);

  // 5. Gửi lại yêu cầu kèm chữ ký thanh toán
  console.log("🚀 Đang gửi thanh toán lên máy chủ DECA...");
  const paid = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${DECA_API_KEY}`,
      ...client.encodePaymentSignatureHeader(payment),
    },
    body,
  });

  if (paid.status === 201 || paid.status === 200) {
    const result = await paid.json();
    console.log("🎉🎉🎉 CHÚC MỪNG BẠN ĐÃ HOÀN THÀNH NHIỆM VỤ SANDBOX TEST!");
    console.log("📋 Thông tin Test:", JSON.stringify(result, null, 2));
    console.log("👉 Hệ thống DECA Rewards sẽ tự động ghi nhận điểm nhiệm vụ cho bạn.");
  } else {
    const errText = await paid.text();
    console.error(`❌ Thanh toán chưa thành công (Status ${paid.status}):`, errText);
    console.log("💡 Kiểm tra xem ví của bạn đã có đủ 1 test USDC trên mạng Base Sepolia chưa nhé.");
  }
}

run().catch((err) => {
  console.error("❌ Đã xảy ra lỗi không mong muốn:", err);
});
