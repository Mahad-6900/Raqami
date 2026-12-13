"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * Swagger UI for the REST API. The UI bundle loads from a CDN, so the app
 * needs no extra dependency; the document is served by /api/docs.
 */
export default function ApiDocsPage() {
  useEffect(() => {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css";
    document.head.appendChild(stylesheet);

    const script = document.createElement("script");
    script.src = "https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js";
    script.crossOrigin = "anonymous";
    script.onload = () => {
      const factory = (window as unknown as {
        SwaggerUIBundle?: (options: Record<string, unknown>) => void;
      }).SwaggerUIBundle;
      factory?.({
        url: "/api/docs",
        dom_id: "#swagger-ui",
        deepLinking: true,
        docExpansion: "list",
        defaultModelsExpandDepth: 0,
      });
    };
    document.body.appendChild(script);

    return () => {
      stylesheet.remove();
      script.remove();
    };
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <div className="flex items-center justify-between border-b border-black/10 px-4 py-3">
        <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-black/70 hover:text-black">
          <ArrowLeft className="h-4 w-4" /> Back to operations
        </Link>
        <p className="text-xs text-black/45">RAQAMI REST API · OpenAPI 3.0</p>
      </div>
      <div id="swagger-ui" />
    </div>
  );
}
