import https from "node:https";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

export class ImportProblem extends Error {}
export function validateLink(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ImportProblem("Provide a public HTTPS tree link.");
  }
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    isIP(url.hostname) ||
    url.hostname.startsWith("[") ||
    !url.hostname.includes(".") ||
    url.hostname.endsWith(".") ||
    /\.(local|internal|localhost|home|test|invalid)$/.test(url.hostname)
  )
    throw new ImportProblem(
      "Use a public HTTPS site without credentials or a custom port.",
    );
  return url;
}
export function publicIP(value) {
  const ip = ipaddr.process(value);
  return ip.range() === "unicast";
}
// Resolve and pin the public IPv4 address on every hop. No cookies, browser,
// credential forwarding, script execution or subresource requests.
export async function fetchTree(value, signal = AbortSignal.timeout(18000)) {
  return (await fetchResource(value, signal)).bytes.toString("utf8");
}
export async function fetchResource(value, signal = AbortSignal.timeout(8000)) {
  let url = validateLink(value);
  for (let n = 0; n < 4; n++) {
    const addresses = await lookup(url.hostname, { family: 4, all: true });
    if (!addresses.length || !addresses.every((a) => publicIP(a.address)))
      throw new ImportProblem("The link must resolve to a public address.");
    const res = await new Promise((resolve, reject) => {
      https
        .get(
          url,
          {
            signal,
            agent: false,
            family: 4,
            lookup: (_h, _o, cb) => cb(null, addresses[0].address, 4),
            headers: {
              Accept:
                "text/html,application/json,text/plain,application/x-gedcom,application/pdf,image/*",
              "User-Agent":
                "JewishFamilyTree/1.0 (+https://jewishfamilytree.org)",
            },
          },
          resolve,
        )
        .on("error", reject);
    });
    if (
      [301, 302, 303, 307, 308].includes(res.statusCode) &&
      res.headers.location
    ) {
      res.destroy();
      url = validateLink(new URL(res.headers.location, url));
      continue;
    }
    if (res.statusCode !== 200) {
      res.destroy();
      throw new ImportProblem(
        "The source returned HTTP " +
          res.statusCode +
          ". Use a publicly readable link or paste an agent export.",
      );
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of res) {
      size += chunk.length;
      if (size > 5000000)
        throw new ImportProblem(
          "Source exceeds 5 MB. Submit a smaller branch.",
        );
      chunks.push(chunk);
    }
    return {
      bytes: Buffer.concat(chunks),
      type: (res.headers["content-type"] || "")
        .split(";")[0]
        .trim()
        .toLowerCase(),
      finalURL: url.href,
    };
  }
  throw new ImportProblem("Too many redirects. Use a direct link.");
}
