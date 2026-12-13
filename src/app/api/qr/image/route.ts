import QRCode from "qrcode";

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("text") ?? "";
  if (!text) return new Response("Missing text", { status: 400 });
  const svg = await QRCode.toString(text.slice(0, 512), {
    type: "svg",
    margin: 1,
    width: 320,
    color: { dark: "#111A17", light: "#F4F8F5" },
    errorCorrectionLevel: "M",
  });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
