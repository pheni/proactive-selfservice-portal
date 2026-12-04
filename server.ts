import express from "express";
import http from "http";
import https from "https";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function proxyUpstreamRequest(
  targetUrl: string,
  method: string,
  headers: Record<string, string>,
  bodyStr?: string,
  timeoutMs: number = 180000
): Promise<{ status: number; statusText: string; contentType: string; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === "http:" ? http : https;
    const reqHeaders: Record<string, string> = { ...headers };
    if (bodyStr !== undefined) {
      reqHeaders["Content-Length"] = String(Buffer.byteLength(bodyStr, "utf8"));
    }

    const upstreamReq = transport.request(
      parsed,
      {
        method,
        headers: reqHeaders,
        timeout: timeoutMs,
      },
      (upstreamRes) => {
        const chunks: Buffer[] = [];
        upstreamRes.on("data", (chunk: Buffer) => chunks.push(chunk));
        upstreamRes.on("end", () => {
          resolve({
            status: upstreamRes.statusCode || 502,
            statusText: upstreamRes.statusMessage || "",
            contentType: String(upstreamRes.headers["content-type"] || "application/json"),
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );

    upstreamReq.setTimeout(timeoutMs, () => {
      upstreamReq.destroy(new Error(`Upstream ServiceNow request timed out after ${timeoutMs}ms`));
    });
    upstreamReq.on("error", reject);
    if (bodyStr !== undefined) {
      upstreamReq.write(bodyStr);
    }
    upstreamReq.end();
  });
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  server.setTimeout(185000);
  server.requestTimeout = 185000;
  server.headersTimeout = 185000;
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3002;

  app.use(express.json());

  // API routes go here
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", environment: process.env.NODE_ENV || 'development' });
  });

  // Localhost test proxy for ServiceNow Virtual Agent embed (eliminates X-Frame-Options/CSP for localhost testing)
  const SN_TARGET = (process.env.VITE_SERVICENOW_URL as string) || "https://tataamericaintlcorpdemo3.service-now.com";
  app.get("/api/sn-va-embed", async (req, res) => {
    try {
      const targetUrl = `${SN_TARGET}/$sn_va_web_client_app_embed.do?sysparm_skip_load_history=1`;
      const snRes = await proxyUpstreamRequest(targetUrl, "GET", {}, undefined, 180000);
      const snData = snRes.body;
      res.removeHeader('X-Frame-Options');
      res.removeHeader('x-frame-options');
      res.removeHeader('Content-Security-Policy');
      res.removeHeader('content-security-policy');
      res.set('Content-Type', 'text/html');
      res.send(snData);
    } catch (err: any) {
      res.status(502).send("ServiceNow VA Proxy Error: " + err.message);
    }
  });
  app.all(["/api/now/*", "/api/taair/*", "/api/sn_itsm_gen_ai/*", "/api/sn_va_as_service/*"], async (req, res) => {
    try {
      const targetUrl = `${SN_TARGET}${req.originalUrl}`;
      const headers: Record<string, string> = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      };
      if (req.headers.authorization) {
        headers['Authorization'] = req.headers.authorization as string;
        try {
          const b64 = (req.headers.authorization as string).replace(/^Basic\s+/i, '');
          const decoded = Buffer.from(b64, 'base64').toString('utf8');
          const [u] = decoded.split(':');
          console.log(`[SN Proxy] Request for user "${u}" to: ${targetUrl}`);
        } catch {
          console.log(`[SN Proxy] Request to: ${targetUrl}`);
        }
      } else {
        console.warn(`[SN Proxy] WARNING: No Authorization header received for: ${targetUrl}`);
      }

      const bodyStr =
        req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0
          ? JSON.stringify(req.body)
          : undefined;

      const snRes = await proxyUpstreamRequest(targetUrl, req.method, headers, bodyStr, 180000);
      const snData = snRes.body;
      console.log(`[SN Proxy] ServiceNow responded with HTTP ${snRes.status}`);
      if (snRes.status !== 200) {
        console.warn(`[SN Proxy] Response body:`, snData.substring(0, 300));
      }

      res.status(snRes.status);
      res.removeHeader('WWW-Authenticate');
      res.removeHeader('www-authenticate');
      if (snRes.status >= 400 && (snRes.contentType.includes('text/html') || /^\s*<!doctype/i.test(snData))) {
        res.set('Content-Type', 'application/json');
        res.json({
          success: false,
          status: snRes.status,
          error: `ServiceNow upstream returned HTTP ${snRes.status} (${snRes.statusText || 'Error'})`,
        });
        return;
      }
      res.set('Content-Type', snRes.contentType || 'application/json');
      res.send(snData);
    } catch (err: any) {
      const causeDetail = err?.cause ? ` | cause=${JSON.stringify(err.cause)}` : '';
      const codeDetail = err?.code ? ` | code=${err.code}` : '';
      console.error(`[SN Proxy Error] ${err?.message || err}${codeDetail}${causeDetail}`, err);
      res.status(502).json({
        success: false,
        error: 'ServiceNow Proxy Error',
        message: err?.message || 'Upstream request failed',
        code: err?.code || err?.cause?.code
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production serving
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
