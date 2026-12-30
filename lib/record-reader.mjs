import { parse } from "parse5";
import { createHash } from "node:crypto";
import { fetchResource } from "./link.mjs";

const skip = new Set([
  "script",
  "style",
  "svg",
  "iframe",
  "noscript",
  "nav",
  "footer",
  "template",
  "form",
  "head",
]);
function visible(html) {
  const todo = [parse(html)],
    out = [];
  while (todo.length) {
    const n = todo.pop();
    if (
      skip.has(n.tagName) ||
      n.attrs?.some(
        (a) =>
          a.name === "hidden" ||
          (a.name === "aria-hidden" && a.value === "true"),
      )
    )
      continue;
    if (n.nodeName === "#text") out.push(n.value);
    for (let i = (n.childNodes?.length || 0) - 1; i >= 0; i--)
      todo.push(n.childNodes[i]);
  }
  return out.join(" ");
}
async function pdfText(bytes) {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes), {
    isEvalSupported: false,
    verbosity: 0,
    useWorkerFetch: false,
    useSystemFonts: false,
  });
  const pages = [];
  try {
    for (let n = 1; n <= Math.min(pdf.numPages, 15); n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      pages.push(
        items
          .map((i) => i.str || "")
          .join(" ")
          .slice(0, 30000),
      );
      page.cleanup();
    }
    return { pages, partial: pdf.numPages > 15 };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export async function readRecord(url, fetcher = fetchResource) {
  const checkedAt = new Date().toISOString();
  try {
    const { bytes, type, finalURL } = await fetcher(url);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const meta = { checkedAt, hash, finalURL };
    if (type.startsWith("image/")) return { ...meta, check: "scan" };
    let pages,
      partial = false;
    if (
      type === "application/pdf" ||
      bytes.subarray(0, 5).toString() === "%PDF-"
    ) {
      try {
        ({ pages, partial } = await pdfText(bytes));
      } catch {
        return { ...meta, check: "scan" };
      }
    } else if (
      ["text/plain", "text/html", "application/xhtml+xml"].includes(type)
    ) {
      const raw = bytes.toString("utf8");
      partial = raw.length > 800000;
      pages = [
        type === "text/plain"
          ? raw.slice(0, 800000)
          : visible(raw.slice(0, 800000)),
      ];
    } else return { ...meta, check: "unsupported" };
    pages = pages.map((p) => p.replace(/\s+/gu, " ").trim());
    const body = pages.join(" ");
    if (!body.trim()) return { ...meta, check: "scan" };
    if (
      /captcha|verify you are human|access denied|just a moment|enable javascript|sign in to (view|access)|login required/i.test(
        body.slice(0, 2000),
      )
    )
      return { ...meta, check: "blocked" };
    return { ...meta, pages, check: partial ? "partial" : "read" };
  } catch {
    return { checkedAt, check: "unavailable" };
  }
}
